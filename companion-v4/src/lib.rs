mod sync;
#[cfg(target_arch = "wasm32")]
mod plugin {
    wit_bindgen::generate!({path:"../build/wit",world:"wrist",generate_all});
    use super::sync::*;
    use astrobox::psys_host_v4::{
        device, interconnect, register,
        ui::{self, Element as E, ElementType as T, Event},
    };
    use exports::astrobox::psys_plugin_v4::{event, lifecycle};
    use std::{cell::RefCell, time::Instant};
    thread_local! {static STATE: RefCell<SyncState> = RefCell::new(SyncState::default());}
    fn update<R>(f: impl FnOnce(&mut SyncState) -> R) -> R {
        STATE.with(|s| f(&mut s.borrow_mut()))
    }
    fn button(text: &str, id: &str) -> E {
        E::new(T::Button, Some(text)).on(Event::Click, id)
    }
    fn draw() {
        update(|s| {
            if s.root.is_empty() {
                return;
            }
            let mut root = E::new(T::Div, None)
                .flex()
                .flex_direction(ui::FlexDirection::Column)
                .padding(16)
                .gap(12)
                .child(E::new(T::P, Some("WristDOT Link  ·  9 Pro")))
                .child(E::new(T::P, Some(&s.note)));
            match s.step {
                Step::Home => root = root.child(button("核对唯一连接的手环", "start")),
                Step::Ready => {
                    root = root
                        .child(
                            E::new(T::Input, None)
                                .prop("placeholder", "本人的 /exec 地址")
                                .on(Event::Input, "url")
                                .on(Event::Change, "url"),
                        )
                        .child(button("检查地址", "check"))
                }
                Step::Checked => root = root.child(button("发送个人服务地址", "send")),
                _ => {}
            }
            if s.step != Step::Home {
                root = root.child(button("取消同步", "cancel"))
            }
            ui::render(&s.root, root)
        })
    }
    async fn action(key: &str) {
        if key == "cancel" {
            update(|s| s.reset("已取消。已写入的配置请在手环核对。"));
            return;
        }
        if key == "start" && update(|s| s.step == Step::Home) {
            let id = format!(
                "{:016x}{:08x}",
                std::hash::RandomState::new().hash_one("wd"),
                std::hash::RandomState::new().hash_one("sync") as u32
            );
            update(|s| s.begin(&id, Instant::now()));
            draw();
            let devices = device::get_connected_device_list().await;
            if !update(|s| s.live(&id)) {
                return;
            }
            if devices.len() != 1 {
                update(|s| s.reset("请只连接自己的 9 Pro，再在手环点「接收配置」。"));
                return;
            }
            let addr = devices[0].addr.clone();
            if register::register_interconnect_recv(addr.clone(), PKG.into())
                .await
                .is_err()
            {
                update(|s| s.fail(&id));
                return;
            }
            if !update(|s| s.listen(&id, &addr, &devices[0].name)) {
                return;
            }
            draw();
            let msg = serde_json::json!({"type":"wd.hello","id":id}).to_string();
            if interconnect::send_qaic_message(addr, PKG.into(), msg)
                .await
                .is_err()
            {
                update(|s| s.fail(&id))
            }
        } else if key == "check" {
            update(|s| s.check())
        } else if key == "send" {
            if let Some((addr, id, msg)) = update(|s| s.offer()) {
                draw();
                let devices = device::get_connected_device_list().await;
                if devices.len() != 1
                    || devices[0].addr != addr
                    || !update(|s| s.live(&id))
                    || interconnect::send_qaic_message(addr, PKG.into(), msg)
                        .await
                        .is_err()
                {
                    update(|s| s.fail(&id))
                }
            }
        }
    }
    use std::hash::BuildHasher;
    struct Link;
    impl lifecycle::Guest for Link {
        async fn on_load() {}
    }
    impl event::Guest for Link {
        async fn on_event(kind: event::EventType, payload: String) -> String {
            if matches!(kind, event::EventType::InterconnectMessage)
                && update(|s| s.receive(&payload))
            {
                draw()
            }
            String::new()
        }
        async fn on_ui_render(root: String) {
            update(|s| {
                s.root = root;
                s.expire();
            });
            draw()
        }
        async fn on_ui_event(key: String, event: Event, data: String) -> String {
            if key == "url" {
                update(|s| s.input(&data))
            } else if matches!(event, Event::Click) {
                action(&key).await;
                draw()
            }
            String::new()
        }
        async fn on_card_render(_: String) {}
    }
    export!(Link);
}
