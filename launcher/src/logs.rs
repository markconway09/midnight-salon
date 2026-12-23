//! Keeps the game's technical logs as text files in the per-user data folder.

use std::{
    fs::{self, OpenOptions},
    io::{self, Write},
    path::{Path, PathBuf},
};

/// How many match logs to keep. The oldest go first.
const KEEP: usize = 60;
/// No single file grows beyond this.
const MOST: u64 = 12 * 1024 * 1024;

pub struct Logs {
    dir: PathBuf,
}

impl Logs {
    pub fn new(data: &Path) -> Self {
        Self { dir: data.join("logs") }
    }

    #[cfg(test)]
    pub fn dir(&self) -> &Path {
        &self.dir
    }

    /// Add text to a log. Names come from the page, so only plain ones are accepted.
    pub fn append(&self, name: &str, text: &str) -> io::Result<()> {
        if name.is_empty() || name.len() > 60 || !name.bytes().all(|b| b.is_ascii_alphanumeric() || b == b'-') {
            return Err(io::Error::new(io::ErrorKind::InvalidInput, "not a log name"));
        }
        fs::create_dir_all(&self.dir)?;
        let path = self.dir.join(format!("{name}.log"));
        let new = !path.exists();
        let mut file = OpenOptions::new().create(true).append(true).open(path)?;
        if file.metadata()?.len() < MOST {
            file.write_all(text.as_bytes())?;
        }
        if new {
            self.prune();
        }
        Ok(())
    }

    /// A line about the launcher itself.
    pub fn note(&self, text: &str) {
        let _ = self.append("launcher", &format!("{} {text}\n", since_epoch()));
    }

    pub fn open(&self) {
        let _ = fs::create_dir_all(&self.dir);
        let _ = open::that_detached(&self.dir);
    }

    /// Names carry the date, so sorting them sorts by age.
    fn prune(&self) {
        let Ok(files) = fs::read_dir(&self.dir) else { return };
        let mut old: Vec<PathBuf> = files
            .flatten()
            .map(|f| f.path())
            .filter(|p| p.file_name().and_then(|n| n.to_str()).is_some_and(|n| n.starts_with("match-") && n.ends_with(".log")))
            .collect();
        old.sort();
        for path in old.iter().take(old.len().saturating_sub(KEEP)) {
            let _ = fs::remove_file(path);
        }
    }
}

fn since_epoch() -> u64 {
    std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map_or(0, |d| d.as_secs())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn writes_plain_names_only_and_keeps_the_newest() {
        let data = std::env::temp_dir().join(format!("midnight-salon-test-{}", std::process::id()));
        let logs = Logs::new(&data);
        logs.append("match-2026-01-01-000000", "one\n").unwrap();
        logs.append("match-2026-01-01-000000", "two\n").unwrap();
        assert_eq!(fs::read_to_string(logs.dir().join("match-2026-01-01-000000.log")).unwrap(), "one\ntwo\n");
        for bad in ["", "../x", "a/b", "a\\b", "c:x", "a.b"] {
            assert!(logs.append(bad, "x").is_err(), "{bad}");
        }
        logs.append("game-2026-01-01", "stays\n").unwrap();
        for i in 1..=KEEP {
            logs.append(&format!("match-2026-01-02-{i:06}"), "x\n").unwrap();
        }
        assert!(!logs.dir().join("match-2026-01-01-000000.log").exists());
        assert!(logs.dir().join("game-2026-01-01.log").exists());
        assert_eq!(fs::read_dir(logs.dir()).unwrap().count(), KEEP + 1);
        fs::remove_dir_all(data).unwrap();
    }
}
