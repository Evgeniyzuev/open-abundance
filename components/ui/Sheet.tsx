"use client";

import { X } from "lucide-react";
import { useEdgeSwipeBack, useHistoryLayer } from "@/lib/historyLayer";
import { createElement, useEffect, useRef, type CSSProperties, type FormEventHandler, type ReactNode } from "react";

// Open sheets, topmost last: Escape closes only the topmost one.
const openSheets: symbol[] = [];

// Sheets that lock the page right now (visible ones), and whether each is full-screen. The first lock saves the
// body's own styles, the last unlock puts them back, so nested and hidden sheets never restore each other's state.
const lockingSheets = new Map<symbol, boolean>();
let savedBody: { overflow: string; position: string; top: string; width: string } | null = null;
let pinnedScrollY: number | null = null;

function setScrollLock(token: symbol, locked: boolean, fullscreen: boolean) {
  if (locked === lockingSheets.has(token)) return;
  if (locked) lockingSheets.set(token, fullscreen);
  else lockingSheets.delete(token);
  const body = document.body;
  if (lockingSheets.size > 0 && !savedBody) {
    savedBody = { overflow: body.style.overflow, position: body.style.position, top: body.style.top, width: body.style.width };
  }
  if (!savedBody) return;
  const pin = [...lockingSheets.values()].some(Boolean);
  body.style.overflow = lockingSheets.size > 0 ? "hidden" : savedBody.overflow;
  // iOS ignores overflow: hidden on the page behind. A fullscreen sheet pins the page in place so a drag on the sheet can
  // never scroll it or shift the visible viewport (which used to drag the whole sheet away from the screen).
  if (pin && pinnedScrollY === null) {
    pinnedScrollY = window.scrollY;
    body.style.position = "fixed";
    body.style.top = `${-pinnedScrollY}px`;
    body.style.width = "100%";
  } else if (!pin && pinnedScrollY !== null) {
    const scrollY = pinnedScrollY;
    pinnedScrollY = null;
    body.style.position = savedBody.position;
    body.style.top = savedBody.top;
    body.style.width = savedBody.width;
    window.scrollTo(0, scrollY);
  }
  if (lockingSheets.size === 0) savedBody = null;
}

/**
 * Shared modal: bottom sheet on phones, centred card on wide screens.
 * Handles Escape, backdrop tap, swipe-down on the grabber, focus move/return and scroll lock.
 * `fullscreen` makes it a full-screen page (same as the post detail view), good for long content. A full-screen sheet
 * also closes with the system Back (Android button, browser back, iOS edge swipe in Safari) and with a swipe from the
 * left edge, which an installed iOS app has no system gesture for; the close cross stays in the top right.
 * `bare` leaves the header to the children (Cancel/Done style forms); `as="form"` renders the sheet as a form.
 */
export default function Sheet({
  ariaLabel,
  as = "section",
  bare = false,
  children,
  backCloses = false,
  className = "",
  closeLabel = "",
  dismissible = true,
  fullscreen = false,
  style,
  title,
  titleId,
  onClose,
  onSubmit
}: {
  ariaLabel?: string;
  as?: "section" | "form";
  bare?: boolean;
  /** The system Back closes this sheet too, as it does a full-screen one (a half sheet on its own screen, e.g. Home's trail). */
  backCloses?: boolean;
  children: ReactNode;
  className?: string;
  closeLabel?: string;
  dismissible?: boolean;
  /** Fills the screen like the post detail view: no half-height sheet, and the page behind cannot be dragged. */
  fullscreen?: boolean;
  style?: CSSProperties;
  title?: ReactNode;
  titleId?: string;
  /** Optional only for sheets that must be answered (`dismissible={false}`). */
  onClose?: () => void;
  onSubmit?: FormEventHandler<HTMLFormElement>;
}) {
  const sheetRef = useRef<HTMLElement & HTMLFormElement>(null);
  const canDismiss = dismissible && Boolean(onClose);
  const onCloseRef = useRef(onClose);
  const dragStartY = useRef<number | null>(null);
  onCloseRef.current = onClose;

  // A full-screen sheet is a history layer: Back closes it, and every in-app close goes through history too.
  const requestCloseRef = useRef<(() => void) | undefined>(undefined);
  const layered = (fullscreen || backCloses) && canDismiss;
  const closeLayer = useHistoryLayer(layered, () => onCloseRef.current?.());
  const requestClose = layered ? closeLayer : onClose;
  requestCloseRef.current = requestClose;
  const edgeSwipe = useEdgeSwipeBack(closeLayer);

  useEffect(() => {
    const previouslyFocused = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const token = Symbol("sheet");
    // The page behind is locked only while this sheet is on screen. A sheet left open on a tab the person switched
    // away from (a quest card that sent them to the Wallet calculator) sits in a hidden view and must not keep the
    // visible screen from scrolling; it locks again when its tab comes back.
    const element = sheetRef.current;
    const sync = () => setScrollLock(token, Boolean(element && element.getClientRects().length > 0), fullscreen);
    sync();
    const observer = typeof ResizeObserver === "function" && element ? new ResizeObserver(sync) : null;
    if (observer && element) observer.observe(element);
    // Keep focus on a field the content already focused (autoFocus); otherwise focus the dialog itself.
    if (sheetRef.current && !sheetRef.current.contains(document.activeElement)) sheetRef.current.focus();

    openSheets.push(token);
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape" && canDismiss && openSheets[openSheets.length - 1] === token) requestCloseRef.current?.();
    }
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      observer?.disconnect();
      openSheets.splice(openSheets.indexOf(token), 1);
      setScrollLock(token, false, fullscreen);
      previouslyFocused?.focus?.();
    };
  }, [canDismiss, fullscreen]);

  // The standard close button (top right, as on feed posts) is shown for every full-screen sheet, bare or not.
  const showChrome = !bare && canDismiss;
  // (Not for forms: their header already has its own Cancel and Done.)
  const showClose = canDismiss && ((fullscreen && as !== "form") || !bare);

  return (
    <div className={`modal-backdrop${fullscreen ? " sheet-fullscreen-backdrop" : ""}`} role="presentation" onClick={canDismiss ? requestClose : undefined}>
      {createElement(
        as,
        {
          "aria-label": titleId ? undefined : ariaLabel,
          "aria-labelledby": titleId,
          "aria-modal": "true",
          className: `modal-sheet${fullscreen ? " sheet-fullscreen" : ""} ${className}`.trim(),
          style,
          onClick: (event: { stopPropagation: () => void }) => event.stopPropagation(),
          onSubmit,
          ...(fullscreen && canDismiss ? edgeSwipe : {}),
          ref: sheetRef,
          role: "dialog",
          tabIndex: -1
        },
        showChrome && !fullscreen ? (
          <div
            aria-hidden="true"
            className="sheet-grabber"
            key="grabber"
            onPointerDown={(event) => { dragStartY.current = event.clientY; }}
            onPointerUp={(event) => {
              if (dragStartY.current !== null && event.clientY - dragStartY.current > 60) onClose?.();
              dragStartY.current = null;
            }}
          />
        ) : null,
        showClose ? <button className="modal-close" key="close" type="button" aria-label={closeLabel} onClick={requestClose}><X size={18} /></button> : null,
        !bare && title ? <div className="modal-header" key="header"><h2 id={titleId}>{title}</h2></div> : null,
        children
      )}
    </div>
  );
}
