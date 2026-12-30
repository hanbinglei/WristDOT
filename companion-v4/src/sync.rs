use serde_json::{json, Value};
use std::time::{Duration, Instant};
pub const PKG: &str = "org.wristdot.link";
#[derive(PartialEq, Default)]
pub enum Step {
    #[default]
    Home,
    Connecting,
    Waiting,
    Ready,
    Checked,
    Sent,
}
#[derive(Default)]
pub struct SyncState {
    pub root: String,
    pub step: Step,
    pub note: String,
    id: String,
    addr: String,
    url: String,
    start: Option<Instant>,
}
impl SyncState {
    pub fn reset(&mut self, note: &str) {
        *self = Self {
            root: std::mem::take(&mut self.root),
            note: note.to_owned(),
            ..Self::default()
        }
    }
    pub fn begin(&mut self, id: &str, now: Instant) {
        self.reset("正在检查设备");
        self.id = id.into();
        self.start = Some(now);
        self.step = Step::Connecting;
    }
    pub fn expire(&mut self) {
        if self
            .start
            .is_some_and(|x| x.elapsed() >= Duration::from_secs(120))
        {
            self.reset("同步已超时，请在手环核对结果。")
        }
    }
    pub fn live(&mut self, id: &str) -> bool {
        self.expire();
        !id.is_empty() && self.id == id
    }
    pub fn fail(&mut self, id: &str) {
        if self.live(id) {
            self.reset("连接未确认，请检查手环与互联权限。如已发送请在手环核对。")
        }
    }
    pub fn listen(&mut self, id: &str, addr: &str, name: &str) -> bool {
        if !self.live(id) || self.step != Step::Connecting || addr.is_empty() {
            return false;
        }
        self.addr = addr.into();
        self.step = Step::Waiting;
        self.note = format!(
            "{} · {}   与手环编号相同才点「一致」。",
            name,
            &id[18..].to_uppercase()
        );
        true
    }
    pub fn input(&mut self, raw: &str) {
        if self.step != Step::Ready {
            return;
        }
        let v: Value = serde_json::from_str(raw).unwrap_or_default();
        let text = v
            .as_str()
            .or_else(|| v["value"].as_str())
            .unwrap_or(raw)
            .trim();
        self.url = if text.len() <= 240 {
            text.to_owned()
        } else {
            String::new()
        };
    }
    pub fn check(&mut self) {
        self.expire();
        if self.step != Step::Ready {
            return;
        }
        let Some(part) = self
            .url
            .strip_prefix("https://script.google.com/macros/s/")
            .and_then(|x| x.strip_suffix("/exec"))
            .filter(|x| {
                (30..=180).contains(&x.len())
                    && x.bytes()
                        .all(|c| c.is_ascii_alphanumeric() || b"_-".contains(&c))
            })
        else {
            self.url.clear();
            self.note = "请重新填写本人完整的 /exec 网址。".into();
            return;
        };
        self.note = format!(
            "部署末八位  {}   请与 Google 部署页核对，确认后发送。",
            &part[part.len() - 8..]
        );
        self.step = Step::Checked;
    }
    pub fn offer(&mut self) -> Option<(String, String, String)> {
        self.expire();
        if self.step != Step::Checked {
            return None;
        }
        self.step = Step::Sent;
        self.note = format!(
            "部署末八位  {}   与手环一致才点「保存」，正在等回执。",
            &self.url[self.url.len() - 13..self.url.len() - 5]
        );
        Some((
            self.addr.clone(),
            self.id.clone(),
            json!({"type":"wd.offer","id":self.id,"url":std::mem::take(&mut self.url)}).to_string(),
        ))
    }
    pub fn receive(&mut self, payload: &str) -> bool {
        self.expire();
        let Ok(v) = serde_json::from_str::<Value>(payload) else {
            return false;
        };
        if self.id.is_empty() || v["addr"] != self.addr || v["pkgName"] != PKG {
            return false;
        }
        let Ok(m) = serde_json::from_str::<Value>(v["payloadText"].as_str().unwrap_or("")) else {
            return false;
        };
        if m["id"] != self.id {
            return false;
        }
        match m["type"].as_str() {
            Some("wd.ready") if self.step == Step::Waiting => {
                self.step = Step::Ready;
                self.note = "编号已核对，粘贴个人部署网址。".into()
            }
            Some("wd.saved") if self.step == Step::Sent => {
                self.reset("手环已保存。请断开 AstroBox，恢复手机连接。")
            }
            Some("wd.cancel") => self.reset("手环已取消。"),
            _ => return false,
        }
        true
    }
}
#[cfg(test)]
#[path = "tests.rs"]
mod tests;
