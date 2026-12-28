//! Fork: closing a space's last tab puts a fresh terminal in its place, so the
//! space stays. The old tab goes only once the new terminal has started: a
//! failed start leaves it as it was.

use super::*;

/// A last tab being closed: its space, and the panes it had at that moment.
/// Only those go, whatever is added while the new terminal starts.
pub(super) struct Replaced {
    space: String,
    tab: String,
    panes: Vec<String>,
}

impl AppWindow {
    /// Takes over a person's `tab.close` of a space's last tab. False: not one,
    /// close as usual (scripts and `confirmed: true` still close the space).
    pub(super) fn replace_last_tab(&mut self, tab: &str, args: &Value, person: bool, window: &mut Window, cx: &mut Context<Self>) -> bool {
        if !person || args.get("confirmed").and_then(Value::as_bool) == Some(true) {
            return false;
        }
        let Some(space) = self.model.spaces.iter().find(|s| s.tabs.len() == 1 && s.tabs[0].id == tab) else { return false };
        let replaced = Replaced {
            space: space.id.clone(),
            tab: tab.to_owned(),
            panes: space.tabs[0].root.panes().iter().map(|p| p.id.clone()).collect(),
        };
        // A second press while the new terminal starts: one is enough.
        if self.replaced_tabs.values().any(|r| r.tab == tab) {
            return true;
        }
        // Closing a tab of a space that isn't shown doesn't jump to it.
        let focus = self.model.active.as_ref() == Some(&replaced.space);
        match self.prepare_tab(Some(replaced.space.clone()), "", None, None, None, focus, window) {
            Ok(launch) => {
                self.replaced_tabs.insert(launch.pane.clone(), replaced);
                self.start_launch(launch, "tab.close", None, window, cx);
            }
            Err(error) => self.fail(error),
        }
        true
    }

    /// `commit_launch`, and for a launch that replaces a last tab, closing the
    /// old panes. If the space has something else by now (or is gone), the new
    /// terminal isn't needed and ends.
    pub(super) fn commit_replacing(&mut self, replaced: Option<Replaced>, launch: TerminalLaunch, address: &str, cwd: String, same_view: bool, cx: &mut Context<Self>) -> Result<Value, String> {
        let Some(replaced) = replaced else { return self.commit_launch(launch, address, cwd, same_view) };
        let here: Vec<String> = self.model.space(&replaced.space).into_iter()
            .flat_map(|s| s.tabs.iter().flat_map(|t| t.root.panes())).map(|p| p.id.clone()).collect();
        let (old, other): (Vec<_>, Vec<_>) = here.into_iter().partition(|p| replaced.panes.contains(p));
        if !old.is_empty() {
            self.require_document(launch.machine.as_deref())?;
        }
        let result = if !old.is_empty() && other.is_empty() {
            self.commit_launch(launch, address, cwd, same_view)?
        } else {
            // Another screen may have given it a pane already: then it stays.
            if self.model.pane_of(address).is_none() {
                self.kill(vec![address.to_owned()], cx);
            }
            json!({ "ok": true })
        };
        let addresses = old.iter().filter_map(|p| self.model.address_of(p)).collect();
        for pane in &old {
            self.model.remove_pane(pane);
        }
        self.close_terminals(addresses, cx);
        Ok(result)
    }
}
