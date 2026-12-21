"use client";
// A glass dialog for /explore, built on the browser's own <dialog>: it keeps the focus inside while open,
// Escape closes it, a click outside the box closes it, and the focus goes back to the button that opened it
// (or to `returnFocus`). The page behind cannot scroll while it is open.
//
//   <GlassDialog open={open} onClose={() => setOpen(false)} title="Modules">...</GlassDialog>
import { useEffect, useId, useRef } from "react";

export default function GlassDialog({ open, onClose, title, children, className = "", returnFocus = null }) {
  const box = useRef(null);
  const opener = useRef(null);
  const close = useRef(onClose);
  const titleId = useId();

  // Keep the latest onClose without re-adding the listener.
  useEffect(() => { close.current = onClose; }, [onClose]);

  // Open or close the real dialog when `open` changes; remember who opened it.
  useEffect(() => {
    const dialog = box.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      opener.current = returnFocus?.current || document.activeElement;
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open, returnFocus]);

  // Escape or close(): tell the parent, and put the focus back where it was.
  useEffect(() => {
    const dialog = box.current;
    const onClosed = () => {
      close.current?.();
      const back = opener.current;
      opener.current = null;
      if (back?.isConnected) back.focus();
    };
    dialog.addEventListener("close", onClosed);
    return () => dialog.removeEventListener("close", onClosed);
  }, []);

  // A click on the dark area outside the box (the dialog element itself) closes it.
  const outside = (event) => {
    if (event.target === box.current) box.current.close();
  };

  return (
    <dialog ref={box} className={`explore-dialog ${className}`} aria-labelledby={titleId} onClick={outside}>
      <div className="explore-dialog-box">
        <div className="explore-dialog-head">
          <h2 id={titleId} className="explore-dialog-title">{title}</h2>
          <button type="button" className="explore-pill" onClick={() => box.current.close()}>Close ✕</button>
        </div>
        {children}
      </div>
    </dialog>
  );
}
