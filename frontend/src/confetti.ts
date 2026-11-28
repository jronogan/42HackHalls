/** A short burst of confetti. Skipped for people who prefer reduced motion. */
const COLORS = ["#6c5ce7", "#00b894", "#fdcb6e", "#ff7675", "#74b9ff"];

export function confetti(pieces = 90): void {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const layer = document.createElement("div");
  layer.className = "confetti";
  layer.setAttribute("aria-hidden", "true");
  document.body.append(layer);

  for (let i = 0; i < pieces; i++) {
    const piece = document.createElement("i");
    piece.style.background = COLORS[i % COLORS.length];
    layer.append(piece);
    const x = (Math.random() - 0.5) * innerWidth * 0.9;
    const y = -(Math.random() * innerHeight * 0.5 + 80);
    const spin = Math.random() * 720 - 360;
    piece.animate(
      [
        { transform: "translate(0, 0) rotate(0deg)", opacity: 1 },
        { transform: `translate(${x * 0.7}px, ${y}px) rotate(${spin}deg)`, opacity: 1, offset: 0.4 },
        { transform: `translate(${x}px, ${innerHeight * 0.3}px) rotate(${spin * 2}deg)`, opacity: 0 },
      ],
      { duration: 1400 + Math.random() * 900, easing: "cubic-bezier(.2,.6,.4,1)", fill: "forwards" },
    );
  }
  setTimeout(() => layer.remove(), 2500);
}
