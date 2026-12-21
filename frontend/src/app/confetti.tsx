import * as React from "react";
import { useEffect, useRef } from "react";

// Seconds after the tap, when the runner in darkmode.css bursts. The phone's own screen usually arrives around now, but
// nothing says exactly when, so the confetti keeps drifting to cover the gap.
const POP_AT = 0.8;
const FALL_FOR = 1.6;
const COLOURS = ["#228b22", "#0d6efd", "#e5262a", "#f5b81f", "#8b949e"];

const pieces = () => Array.from({ length: 110 }, (_, i) => ({
    angle: Math.random() * Math.PI * 2,
    distance: 100 + Math.random() * 160,
    turn: Math.random() * 6,
    spin: (Math.random() - 0.5) * 4,
    flip: 2 + Math.random() * 3,
    weight: 0.6 + Math.random(),
    colour: COLOURS[i % COLOURS.length],
}));

const STICKER_SIZE = 200;
let sticker: HTMLCanvasElement;

/**
 * Draws a runner with a white edge, like a sticker. The first time can freeze the
 * page for a moment, so call this before it's needed.
 */
export function prepareSticker() {
    if (sticker) {
        return sticker;
    }

    const size = STICKER_SIZE;
    const layer = () => {
        const canvas = document.createElement("canvas");
        canvas.width = canvas.height = size * 1.6;
        return canvas;
    };
    const centre = size * 0.8;
    const emoji = layer();
    const ink = emoji.getContext("2d");
    ink.font = `${size}px system-ui`;
    ink.textAlign = "center";
    ink.textBaseline = "middle";
    ink.fillText("🏃", centre, centre * 1.07);

    const edge = layer();
    const white = edge.getContext("2d");
    white.drawImage(emoji, 0, 0);
    white.globalCompositeOperation = "source-in";
    white.fillStyle = "#fff";
    white.fillRect(0, 0, edge.width, edge.height);

    const cutout = layer();
    const outline = cutout.getContext("2d");
    for (let i = 0; i < 20; i++) {
        const angle = i / 20 * Math.PI * 2;
        outline.drawImage(edge, Math.cos(angle) * size * 0.09, Math.sin(angle) * size * 0.09);
    }
    outline.drawImage(emoji, 0, 0);

    // Blurring is slow, so do it once for the finished shape.
    sticker = layer();
    const context = sticker.getContext("2d");
    context.shadowColor = "rgba(0, 0, 0, 0.35)";
    context.shadowBlur = size * 0.05;
    context.drawImage(cutout, 0, 0);
    // Browsers put drawing off until the result is needed, so ask for some of it.
    context.getImageData(0, 0, 1, 1);
    return sticker;
}

const clamp = (value: number) => Math.min(1, Math.max(0, value));
const easeOut = (p: number) => 1 - (1 - clamp(p)) ** 3;

/** Bursts from the middle of the screen, floats, then drops once `isFalling`. */
export function Confetti({ isFalling }: { isFalling: boolean }) {
    const ref = useRef<HTMLCanvasElement>(null);
    const runner = useRef<HTMLDivElement>(null);
    const fallingSince = useRef<number>(undefined);

    useEffect(() => {
        if (isFalling) {
            fallingSince.current = performance.now();
        }
    }, [isFalling]);

    useEffect(() => {
        if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
            return;
        }

        // Moved by CSS, which keeps going when Safari pauses scripts to open Wallet.
        runner.current.append(prepareSticker());

        const canvas = ref.current;
        const context = canvas.getContext("2d");
        const ratio = Math.min(window.devicePixelRatio || 1, 2);
        const { width, height } = canvas.getBoundingClientRect();
        canvas.width = width * ratio;
        canvas.height = height * ratio;
        // Drawn for a 240 by 500 screen.
        const scale = Math.min(2, Math.max(1, Math.min(width / 240, height / 500))) * ratio;
        const confetti = pieces();
        const start = performance.now();
        let frame: number;

        const draw = () => {
            const now = performance.now();
            const time = (now - start) / 1000;
            const popped = time - POP_AT;
            const falling = fallingSince.current === undefined ? 0 : (now - fallingSince.current) / 1000;
            context.setTransform(1, 0, 0, 1, 0, 0);
            context.clearRect(0, 0, canvas.width, canvas.height);

            if (falling > FALL_FOR) {
                return;
            }

            context.setTransform(scale, 0, 0, scale, canvas.width / 2, canvas.height * 0.48);

            if (popped > 0) {
                confetti.forEach((piece, i) => {
                    // Most of the way at once, then still spreading for a while.
                    const distance = piece.distance * (0.8 * easeOut(popped / 0.7) + 0.2 * easeOut(popped / 2.5));
                    context.save();
                    context.translate(
                        Math.cos(piece.angle) * distance * 0.72 + Math.sin(time * 1.7 + i) * 4,
                        Math.sin(piece.angle) * distance + Math.min(popped, 6) * 4 + 520 * falling * falling * piece.weight,
                    );
                    context.rotate(piece.turn + time * piece.spin);
                    context.scale(1, Math.cos(time * piece.flip + i));
                    context.fillStyle = piece.colour;
                    context.fillRect(-4, -2.5, 8, 5);
                    context.restore();
                });
            }

            frame = requestAnimationFrame(draw);
        };
        draw();

        return () => cancelAnimationFrame(frame);
    }, []);

    return (
        <div aria-hidden="true">
            <canvas ref={ref} className="confetti" />
            <div ref={runner} className="confetti-runner" />
        </div>
    );
}
