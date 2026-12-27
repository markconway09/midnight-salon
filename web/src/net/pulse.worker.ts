// A page that isn't being looked at has its timers slowed down. This one isn't, so a match keeps its connection and its time while you're in another window.
setInterval(() => self.postMessage(0), 1000);
