import * as React from "react";
import { useEffect, useState } from "react";
import { Button, Modal } from "react-bootstrap";
import { Confetti } from "./confetti";

const SITE_URL = "https://getrunpass.com";

// Ignore a double tap on the button that got us here.
const OPENING_MS = 1200;

/** True as soon as the phone's own "add to wallet" screen starts to close. */
function useIsBackFromWallet() {
    const [isBack, setIsBack] = useState(false);

    useEffect(() => {
        let isCovered = false;
        let isOpening = true;
        const cover = () => { isCovered = true; };
        const uncover = () => isCovered && setIsBack(true);
        const onVisibilityChange = () => document.hidden ? cover() : uncover();
        const onTouch = () => !isOpening && setIsBack(true);

        // Some phones, and computers, never tell us. A touch means nothing is in
        // the way any more; failing that, carry on after a moment.
        const wait = navigator.maxTouchPoints > 0 ? 5000 : 1800;
        const timers = [
            window.setTimeout(() => { isOpening = false; }, OPENING_MS),
            window.setTimeout(() => !isCovered && setIsBack(true), wait),
        ];

        window.addEventListener("blur", cover);
        window.addEventListener("focus", uncover);
        window.addEventListener("pointerdown", onTouch);
        document.addEventListener("visibilitychange", onVisibilityChange);

        return () => {
            timers.forEach(timer => window.clearTimeout(timer));
            window.removeEventListener("blur", cover);
            window.removeEventListener("focus", uncover);
            window.removeEventListener("pointerdown", onTouch);
            document.removeEventListener("visibilitychange", onVisibilityChange);
        };
    }, []);

    return isBack;
}

function AfterPassContent({ onClose }: { onClose: () => void }) {
    const isBack = useIsBackFromWallet();
    const [isLinkCopied, setIsLinkCopied] = useState(false);

    // Opens the phone's share menu, or copies the link in browsers without one.
    const shareSite = async () => {
        try {
            if (navigator.share) {
                await navigator.share({ title: "getrunpass.com", url: SITE_URL });
            } else {
                await navigator.clipboard.writeText(SITE_URL);
                setIsLinkCopied(true);
            }
        } catch (e) {
            // Closing the share menu without picking anything also lands here.
            if (e.name !== "AbortError") {
                console.error("Error sharing:", e);
            }
        }
    }

    return (
        <Modal.Body className="after-pass">
            <Confetti isFalling={isBack} />
            {isBack ? (
                <div className="after-pass-note">
                    <h2>Thanks, enjoy your runpass!</h2>
                    <p>If you have any suggestions, <a target="_blank" href="mailto:billy.trend@gmail.com">let me know</a>.</p>
                    <p>Please also check out my other project, <a target="_blank" rel="noopener" href="https://dailycryptic.com">Daily Cryptic</a>, a small daily crossword.</p>
                    <div className="after-pass-actions">
                        <Button variant="outline-secondary" onClick={onClose}>Go back</Button>
                        <Button variant="outline-secondary" onClick={shareSite}>Share getrunpass.com</Button>
                        {isLinkCopied && <span role="status">Link copied</span>}
                    </div>
                </div>
            ) : (
                <p className="after-pass-opening" role="status">Opening your pass...</p>
            )}
        </Modal.Body>
    );
}

export function AfterPass({ show, onClose }: { show: boolean; onClose: () => void }) {
    return (
        <Modal fullscreen backdrop={false} show={show} onHide={onClose} className="after-pass-modal" aria-label="Your pass">
            <AfterPassContent onClose={onClose} />
        </Modal>
    );
}
