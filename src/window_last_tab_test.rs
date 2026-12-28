// Fork test, pulled into `window::tests` by `include!`: the helpers it uses are private there.
#[test]
fn closing_a_last_tab_puts_a_fresh_terminal_in_its_place() {
    in_own_process("last_tab_replaced");
}

#[gpui::test]
fn last_tab_replaced(cx: &mut gpui::TestAppContext) {
    use serde_json::json;
    if !running_alone("last_tab_replaced") {
        return;
    }
    let (view, cx) = pin_world(cx);
    let (send, calls) = std::sync::mpsc::channel();
    let refuse = std::sync::Arc::new(std::sync::atomic::AtomicBool::new(false));
    let refusing = refuse.clone();
    let mut n = 0;
    let core = crate::hc::with_test_rpc(move |request| {
        let method = request["method"].as_str().unwrap_or_default();
        if matches!(method, "terminal.run" | "terminal.kill") {
            send.send((method.to_owned(), request["params"].clone())).unwrap();
        }
        if method != "terminal.run" {
            return Some(Ok(json!({})));
        }
        if refusing.load(std::sync::atomic::Ordering::SeqCst) {
            return Some(Err(json!({"kind":"spawn_failed","message":"no shell"})));
        }
        n += 1;
        Some(Ok(json!({"address": format!("new{n}")})))
    });
    view.update_in(cx, |this, _, _| {
        this.core = core;
        this.documents.entry(String::new()).or_default().available = true;
        this.model.show_space("s1");
        this.cwds.insert("t2".into(), "/work".into());
    });
    // Each terminal started ("run") or ended (its address), in order.
    let calls = || calls.try_iter().map(|(m, p)| if m == "terminal.run" { "run".to_owned() } else { p["terminal"].as_str().unwrap().to_owned() }).collect::<Vec<_>>();
    let tabs = |cx: &mut gpui::VisualTestContext, space: &str| cx.update(|_, cx| {
        view.read(cx).model.space(space).map(|s| s.tabs.iter().flat_map(|t| t.root.terminals()).filter_map(|n| n.terminal().map(str::to_owned)).collect::<Vec<_>>())
    });
    let one = |a: &str| Some(vec![a.to_owned()]);

    // Not the last tab: it just closes.
    go(&view, cx, "tab.close", json!({"id": "a"}));
    assert_eq!((tabs(cx, "s1"), calls()), (one("t2"), vec!["t1".into()]));

    // The last one: two quick presses make one terminal, in the same folder and space.
    cx.update(|window, cx| view.update(cx, |this, cx| {
        this.dispatch("tab.close", &json!({}), true, window, cx);
        this.dispatch("tab.close", &json!({}), true, window, cx);
        assert!(this.model.tab("b").is_some(), "the old tab stays until the new one is there");
        assert!(this.overlays.is_empty(), "nothing is asked");
    }));
    cx.run_until_parked();
    assert_eq!((tabs(cx, "s1"), calls()), (one("new1"), vec!["run".into(), "t2".into()]));
    cx.update(|_, cx| {
        let this = view.read(cx);
        assert_eq!(this.model.active.as_deref(), Some("s1"));
        assert_eq!(this.model.spaces.iter().map(|s| s.id.as_str()).collect::<Vec<_>>(), ["s1", "s2"], "the space keeps its place");
        assert_eq!(this.cwds.get("new1").map(String::as_str), Some("/work"));
        assert!(this.replaced_tabs.is_empty());
    });

    // Closing the only pane of the only tab is the same.
    go(&view, cx, "pane.close", json!({}));
    assert_eq!((tabs(cx, "s1"), calls()), (one("new2"), vec!["run".into(), "new1".into()]));

    // In a space that isn't shown: replaced, without jumping there.
    go(&view, cx, "tab.close", json!({"id": "d"}));
    go(&view, cx, "tab.close", json!({"id": "c"}));
    assert_eq!((tabs(cx, "s2"), calls()), (one("new3"), vec!["t4".into(), "run".into(), "t3".into()]));
    assert_eq!(shown(&view, cx).0, "s1");

    // No new terminal: the old one is kept, and closing works again later.
    refuse.store(true, std::sync::atomic::Ordering::SeqCst);
    go(&view, cx, "tab.close", json!({}));
    assert_eq!((tabs(cx, "s1"), calls()), (one("new2"), vec!["run".into()]));
    cx.update(|_, cx| assert!(view.read(cx).replaced_tabs.is_empty()));
    refuse.store(false, std::sync::atomic::Ordering::SeqCst);

    // Something else is in the space by the time the new terminal is there: it isn't needed.
    // `during` runs right after the close, before the new terminal has started.
    let close_then = |cx: &mut gpui::VisualTestContext, during: &dyn Fn(&mut super::AppWindow)| {
        cx.update(|window, cx| view.update(cx, |this, cx| {
            this.dispatch("tab.close", &json!({}), true, window, cx);
            during(this);
        }));
        cx.run_until_parked();
    };
    close_then(cx, &|this| { this.model.add_tab("s1", crate::model::Tab::new("e", "", "pe", "sib")); });
    assert_eq!((tabs(cx, "s1"), calls()), (one("sib"), vec!["run".into(), "new4".into(), "new2".into()]), "another tab arrived");
    close_then(cx, &|this| { this.model.split("pe", crate::layout::Axis::Row, "pf", "split"); });
    assert_eq!((tabs(cx, "s1"), calls()), (one("split"), vec!["run".into(), "new5".into(), "sib".into()]), "a pane added since is kept");
    // Another screen placed the new terminal first: that one is kept.
    close_then(cx, &|this| { this.model.add_tab("s1", crate::model::Tab::new("e2", "", "pe2", "new6")); });
    assert_eq!((tabs(cx, "s1"), calls()), (one("new6"), vec!["run".into(), "split".into()]), "a terminal placed elsewhere lives on");
    // The layout went away meanwhile: the old tab stays, as for any launch.
    close_then(cx, &|this| {
        this.model.add_tab("s1", crate::model::Tab::new("e3", "", "pe3", "other"));
        this.documents.get_mut("").unwrap().available = false;
    });
    assert_eq!((tabs(cx, "s1"), calls()), (Some(vec!["new6".into(), "other".into()]), vec!["run".into(), "new7".into()]));
    view.update_in(cx, |this, _, _| {
        this.documents.get_mut("").unwrap().available = true;
        this.model.remove_tab("e3");
        this.model.remove_tab("e2");
        this.model.add_space("s1", "one", "", crate::model::Tab::new("e", "", "pf", "split"));
    });
    // The old tab now belongs to another space: that one isn't touched.
    close_then(cx, &|this| {
        this.model.add_tab("s1", crate::model::Tab::new("g", "", "pg", "stays"));
        this.model.remove_tab("e");
        this.model.add_space_unshown("s3", "three", "", crate::model::Tab::new("e", "", "pf", "split"));
    });
    assert_eq!((tabs(cx, "s1"), tabs(cx, "s3"), calls()), (one("stays"), one("split"), vec!["run".into(), "new8".into()]));
    // The space closed meanwhile: no terminal is left behind, and no error shows.
    close_then(cx, &|this| { this.model.remove_space("s1"); });
    assert_eq!((tabs(cx, "s1"), calls()), (None, vec!["run".into(), "new9".into()]));
    // (Two toasts are up, from the refused start and the missing layout above.)
    cx.update(|_, cx| assert_eq!(view.read(cx).overlays.len(), 2));

    // A pane's id isn't a tab's.
    cx.update(|window, cx| view.update(cx, |this, cx| {
        assert!(!this.replace_last_tab("pf", &json!({}), true, window, cx));
        this.model.add_space("s1", "one", "", crate::model::Tab::new("h", "", "ph", "last"));
    }));

    // Scripts and `confirmed: true` still close the space.
    cx.update(|window, cx| view.update(cx, |this, cx| {
        assert!(this.run_as("tab.close", json!({}), false, window, cx)["error"].as_str().unwrap().contains("confirmed"));
        assert_eq!(this.run_as("tab.close", json!({"confirmed": true}), false, window, cx), json!({"ok": true}));
    }));
    cx.run_until_parked();
    assert_eq!((tabs(cx, "s1"), calls()), (None, vec!["last".into()]));
    go(&view, cx, "space.select", json!({"id": "s2"}));
    go(&view, cx, "tab.close", json!({"confirmed": true}));
    assert_eq!((tabs(cx, "s2"), calls()), (None, vec!["new3".into()]));
}
