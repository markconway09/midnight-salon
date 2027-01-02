//! Launcher for Midnight Salon. The built web game is embedded in this executable.
//!
//!   midnight-salon                   open the game in its own window
//!   midnight-salon --browser [port]  serve it on this computer and open the default browser
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod logs;

use std::{
    borrow::Cow,
    env,
    io::Read,
    path::PathBuf,
    sync::{mpsc, Arc, Mutex},
    thread,
};

use logs::Logs;
use rust_embed::RustEmbed;
use tao::{
    dpi::LogicalSize,
    event::{Event, WindowEvent},
    event_loop::{ControlFlow, EventLoopBuilder},
    window::{Fullscreen, WindowBuilder},
};
use wry::{
    http::{header::CONTENT_TYPE, Response},
    NewWindowResponse, WebContext, WebViewBuilder,
};

#[derive(RustEmbed)]
#[folder = "../web/dist"]
struct Assets;

type Failure = Box<dyn std::error::Error>;

fn main() {
    let args: Vec<String> = env::args().skip(1).collect();
    let result = match args.first().map(String::as_str) {
        Some("--browser") => serve(args.get(1).and_then(|p| p.parse().ok()).unwrap_or(4600)),
        _ => window(),
    };
    if let Err(e) = result {
        Logs::new(&data_dir()).note(&format!("ERROR couldn't start: {e}"));
        rfd::MessageDialog::new()
            .set_level(rfd::MessageLevel::Error)
            .set_title("Midnight Salon")
            .set_description(format!("The game couldn't start: {e}\n\nTry running it with --browser to play in your web browser."))
            .show();
        std::process::exit(1);
    }
}

/// Look up an embedded file and its content type for a URL path.
fn asset(path: &str) -> Option<(Cow<'static, [u8]>, String)> {
    let path = path.split(['?', '#']).next().unwrap_or("").trim_start_matches('/');
    let path = if path.is_empty() { "index.html" } else { path };
    let mime = mime_guess::from_path(path).first_or_octet_stream().to_string();
    Assets::get(path).map(|f| (f.data, mime))
}

/// Ask Windows to bring the whole game into memory, in the order it lies on the disk. Right after the computer starts, a hard drive needs longer to look for
/// two hundred pictures here and there than to read everything once from front to back. Music isn't included: a piece is read when it's played.
#[cfg(windows)]
fn read_ahead() {
    #[repr(C)]
    struct Range(*const u8, usize);
    #[link(name = "kernel32")]
    extern "system" {
        fn GetCurrentProcess() -> isize;
        fn PrefetchVirtualMemory(process: isize, count: usize, ranges: *const Range, flags: u32) -> i32;
    }
    // The page itself first, then the menus, the cards, and the sounds last.
    const ORDER: [&str; 4] = ["ui/", "art/", "audio/sfx/", "audio/"];
    let place = |name: &str| ORDER.iter().position(|x| name.starts_with(x)).map_or(0, |i| i + 1);
    let mut files: Vec<(usize, &'static [u8])> = Assets::iter()
        .filter(|name| !name.starts_with("audio/music/"))
        .filter_map(|name| match Assets::get(&name)?.data {
            Cow::Borrowed(data) => Some((place(&name), data)),
            Cow::Owned(_) => None,
        })
        .collect();
    files.sort_by_key(|(place, data)| (*place, data.as_ptr() as usize));
    for some in files.chunks(64) {
        let ranges: Vec<Range> = some.iter().map(|(_, data)| Range(data.as_ptr(), data.len())).collect();
        // SAFETY: the ranges lie in this program's own file, which stays where it is. It's only a hint, so nothing depends on the answer.
        unsafe { PrefetchVirtualMemory(GetCurrentProcess(), ranges.len(), ranges.as_ptr(), 0) };
    }
}

/// Read a file off the disk now, so nobody has to wait for it later. What's in memory already takes no time.
fn touch(data: &[u8]) {
    for page in data.chunks(4096) {
        std::hint::black_box(page[0]);
    }
}

/// A few hands that fetch files for the page. The window never does it itself, so it doesn't freeze while the disk is busy.
struct Fetchers(mpsc::Sender<Box<dyn FnOnce() + Send>>);
impl Fetchers {
    fn new(hands: usize) -> Self {
        let (ask, asked) = mpsc::channel::<Box<dyn FnOnce() + Send>>();
        let asked = Arc::new(Mutex::new(asked));
        for _ in 0..hands {
            let asked = asked.clone();
            thread::spawn(move || loop {
                let next = asked.lock().map(|x| x.recv());
                match next {
                    Ok(Ok(job)) => job(),
                    _ => break,
                }
            });
        }
        Self(ask)
    }
    fn fetch(&self, job: impl FnOnce() + Send + 'static) {
        let _ = self.0.send(Box::new(job));
    }
}

enum Ask {
    Fullscreen(bool),
}

/// Decks, settings and logs live in the usual per-user folder.
fn data_dir() -> PathBuf {
    env::var_os("LOCALAPPDATA").map(PathBuf::from).unwrap_or_else(env::temp_dir).join("MidnightSalon")
}

fn window() -> Result<(), Failure> {
    #[cfg(windows)]
    thread::spawn(read_ahead);
    let events = EventLoopBuilder::<Ask>::with_user_event().build();
    let proxy = events.create_proxy();
    let mut window = WindowBuilder::new()
        .with_title("Midnight Salon")
        .with_inner_size(LogicalSize::new(1366.0, 800.0))
        .with_min_inner_size(LogicalSize::new(380.0, 600.0));
    #[cfg(windows)]
    {
        use tao::{dpi::PhysicalSize, platform::windows::{IconExtWindows, WindowBuilderExtWindows}, window::Icon};
        // The title bar and the taskbar each get a picture made for their size on this screen.
        let scale = events.primary_monitor().map_or(1.0, |m| m.scale_factor());
        let icon = |size: f64| Icon::from_resource(1, Some(PhysicalSize::new((size * scale).round() as u32, (size * scale).round() as u32))).ok();
        window = window.with_window_icon(icon(16.0)).with_taskbar_icon(icon(24.0));
    }
    let window = window.build(&events)?;

    let data = data_dir();
    let logs = Arc::new(Logs::new(&data));
    logs.note(concat!("started version ", env!("CARGO_PKG_VERSION")));
    let (missing, fetchers) = (logs.clone(), Fetchers::new(6));
    let mut context = WebContext::new(Some(data));
    let view = WebViewBuilder::new_with_web_context(&mut context)
        .with_asynchronous_custom_protocol("salon".into(), move |_, request, reply| {
            let missing = missing.clone();
            fetchers.fetch(move || {
                let found = match asset(request.uri().path()) {
                    Some((body, mime)) => {
                        touch(&body);
                        Response::builder().header(CONTENT_TYPE, mime).body(body)
                    }
                    None => {
                        missing.note(&format!("missing file {}", request.uri().path()));
                        Response::builder().status(404).body(Cow::Borrowed(&b"Not found"[..]))
                    }
                };
                reply.respond(found.expect("valid response"));
            });
        })
        .with_url("salon://localhost/")
        // The game never leaves its own pages. Artwork sources open in the default browser.
        .with_navigation_handler(|url| url.starts_with("salon://") || url.starts_with("http://salon.localhost"))
        .with_new_window_req_handler(|url, _| {
            if url.starts_with("https://") {
                let _ = open::that_detached(url);
            }
            NewWindowResponse::Deny
        })
        // The page asks for full screen, for the log folder, or for lines to be added to a log.
        .with_ipc_handler(move |message| match message.body().as_str() {
            "fullscreen on" => {
                let _ = proxy.send_event(Ask::Fullscreen(true));
            }
            "fullscreen off" => {
                let _ = proxy.send_event(Ask::Fullscreen(false));
            }
            "logs" => logs.open(),
            body => {
                if let Some((name, text)) = body.strip_prefix("log ").and_then(|b| b.split_once('\n')) {
                    let _ = logs.append(name, text);
                }
            }
        })
        .build(&window)?;

    events.run(move |event, _, flow| {
        let _keep = &view;
        *flow = ControlFlow::Wait;
        match event {
            Event::UserEvent(Ask::Fullscreen(on)) => window.set_fullscreen(on.then_some(Fullscreen::Borderless(None))),
            Event::WindowEvent { event: WindowEvent::CloseRequested, .. } => *flow = ControlFlow::Exit,
            _ => {}
        }
    });
}

/// Serve the game to browsers on this computer only.
fn serve(port: u16) -> Result<(), Failure> {
    let server = tiny_http::Server::http(("127.0.0.1", port)).map_err(|e| e.to_string())?;
    open::that_detached(format!("http://localhost:{port}/"))?;
    let logs = Logs::new(&data_dir());
    logs.note(&format!("serving on port {port}"));
    for request in server.incoming_requests() {
        answer(&logs, port, request);
    }
    Ok(())
}

fn answer(logs: &Logs, port: u16, mut request: tiny_http::Request) {
    if let Some(path) = request.url().strip_prefix("/backend/").map(str::to_owned) {
        let code = if ours(&request, port) { backend(logs, &path, &mut request) } else { 403 };
        let _ = request.respond(tiny_http::Response::empty(code));
        return;
    }
    let reply = match asset(request.url()) {
        Some((body, mime)) => tiny_http::Response::from_data(body)
            .with_header(tiny_http::Header::from_bytes("Content-Type", mime).expect("valid header")),
        None => tiny_http::Response::from_string("Not found").with_status_code(404),
    };
    let _ = request.respond(reply);
}

/// Only the game's own page may write logs. Other sites can't send this header without permission, and can't fake the host.
fn ours(request: &tiny_http::Request, port: u16) -> bool {
    let header = |name: &'static str| request.headers().iter().find(|h| h.field.equiv(name)).map(|h| h.value.as_str());
    let host = header("Host").unwrap_or("");
    *request.method() == tiny_http::Method::Post
        && header("X-Salon") == Some("1")
        && (host == format!("localhost:{port}") || host == format!("127.0.0.1:{port}"))
}

/// What the page can ask of the `--browser` server. Returns an HTTP status.
fn backend(logs: &Logs, path: &str, request: &mut tiny_http::Request) -> u16 {
    if path == "open" {
        logs.open();
        return 200;
    }
    let Some(name) = path.strip_prefix("log/") else { return 404 };
    let mut text = String::new();
    if request.as_reader().take(4 * 1024 * 1024).read_to_string(&mut text).is_err() {
        return 400;
    }
    logs.append(name, &text).map_or(400, |()| 204)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn serves_the_game_and_its_art() {
        assert_eq!(asset("/").unwrap().1, "text/html");
        assert_eq!(asset("/art/night-watch.webp?x=1").unwrap().1, "image/webp");
        assert!(asset("/art/room.night-cafe.webp").is_some());
        assert!(asset("/audio/music/forget-me-not.ogg").unwrap().1.contains("ogg"));
        assert!(asset("/audio/sfx/slide-1.ogg").is_some());
        assert!(asset("/audio/sfx/stroke-1.wav").unwrap().1.contains("wav"));
        assert!(asset("/ui/watch.webp").is_some());
        assert!(asset("/../Cargo.toml").is_none());
    }

    /// Sends one raw request to a real server and returns the status line's code.
    fn status(logs: &Logs, request: &str) -> u16 {
        use std::io::Write;
        let server = tiny_http::Server::http(("127.0.0.1", 0)).unwrap();
        let port = server.server_addr().to_ip().unwrap().port();
        let mut line = std::net::TcpStream::connect(("127.0.0.1", port)).unwrap();
        line.write_all(request.replace("PORT", &port.to_string()).as_bytes()).unwrap();
        answer(logs, port, server.recv().unwrap());
        let mut start = [0; 12];
        line.read_exact(&mut start).unwrap();
        String::from_utf8_lossy(&start[9..]).parse().unwrap()
    }

    #[test]
    fn only_the_games_own_page_can_write_logs() {
        let data = env::temp_dir().join(format!("midnight-salon-serve-{}", std::process::id()));
        let logs = Logs::new(&data);
        let post = |path: &str, headers: &str| format!("POST {path} HTTP/1.1\r\n{headers}Content-Length: 5\r\nConnection: close\r\n\r\nhello");
        assert_eq!(status(&logs, "GET / HTTP/1.1\r\nHost: localhost:PORT\r\nConnection: close\r\n\r\n"), 200);
        assert_eq!(status(&logs, &post("/backend/log/match-a", "Host: localhost:PORT\r\nX-Salon: 1\r\n")), 204);
        assert_eq!(std::fs::read_to_string(logs.dir().join("match-a.log")).unwrap(), "hello");
        assert_eq!(status(&logs, &post("/backend/log/match-b", "Host: localhost:PORT\r\n")), 403);
        assert_eq!(status(&logs, &post("/backend/log/match-b", "Host: evil.example\r\nX-Salon: 1\r\n")), 403);
        assert_eq!(status(&logs, &post("/backend/log/..%2Fmatch-b", "Host: localhost:PORT\r\nX-Salon: 1\r\n")), 400);
        assert_eq!(status(&logs, "GET /backend/open HTTP/1.1\r\nHost: localhost:PORT\r\nX-Salon: 1\r\nConnection: close\r\n\r\n"), 403);
        assert_eq!(std::fs::read_dir(logs.dir()).unwrap().count(), 1);
        std::fs::remove_dir_all(data).unwrap();
    }
}
