// Fork: how to open a folder in this OS's file manager, and what the menu calls it.
// explorer exits 1 even on success, so its exit code is not checked. Pure.
export const folderOpener = (platform, path) => {
  if (platform === "windows") return { label: "Open folder", program: "explorer", args: [path.replace(/\//g, "\\")], checkCode: false };
  if (platform === "macos") return { label: "Open in Finder", program: "open", args: [path], checkCode: true };
  return { label: "Open folder", program: "xdg-open", args: [path], checkCode: true };
};
