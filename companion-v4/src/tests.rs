use super::*;
const ID: &str = "556677889900aabbccddeeff";
const URL: &str = "https://script.google.com/macros/s/FAKE_ONLY_FOR_TESTING_0123456789abcdef/exec";
fn waiting() -> SyncState {
    let mut s = SyncState::default();
    s.begin(ID, Instant::now());
    assert!(s.listen(ID, "abc", "Watch"));
    s
}
fn reply(t: &str) -> String {
    json!({"addr":"abc","pkgName":PKG,"payloadText":json!({"type":t,"id":ID}).to_string()})
        .to_string()
}
#[test]
fn single_offer_and_receipt() {
    let mut s = waiting();
    assert!(s.note.contains("DDEEFF"));
    assert!(s.offer().is_none());
    assert!(s.receive(&reply("wd.ready")));
    s.input(&json!({"value":URL}).to_string());
    s.check();
    assert!(s.note.contains("89abcdef"));
    let (a, id, m) = s.offer().unwrap();
    assert_eq!(a, "abc");
    assert_eq!(id, ID);
    assert_eq!(
        serde_json::from_str::<Value>(&m).unwrap(),
        json!({"type":"wd.offer","url":URL,"id":ID})
    );
    assert!(s.url.is_empty());
    assert!(s.offer().is_none());
    assert!(s.receive(&reply("wd.saved")));
    assert!(!s.receive(&reply("wd.saved")));
    assert!(s.note.contains("已保存"));
}
#[test]
fn reject_foreign_or_expired() {
    let mut s = waiting();
    for key in ["abc", ID, PKG] {
        assert!(!s.receive(&reply("wd.ready").replace(key, "other")))
    }
    assert!(!s.receive(&reply("wd.saved")));
    s.start = Some(Instant::now() - Duration::from_secs(121));
    assert!(!s.receive(&reply("wd.ready")));
    assert!(s.id.is_empty());
}
#[test]
fn invalid_or_cancelled() {
    let mut s = waiting();
    s.receive(&reply("wd.ready"));
    for bad in [
        URL.replace(".com/", ".com.invalid/"),
        URL.replace("/exec", "/dev"),
        format!("{}?key=1", URL),
    ] {
        s.input(&bad);
        s.check();
        assert!(s.offer().is_none())
    }
    s.input(URL);
    s.check();
    assert!(s.receive(&reply("wd.cancel")));
    assert!(s.offer().is_none());
    assert!(s.url.is_empty())
}
