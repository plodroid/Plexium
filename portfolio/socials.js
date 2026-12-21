// Social rows + footer icons: Slack open link and the per-brand micro-animations.
// Swap this for the real Slack invite link when it exists.
const SLACK_URL = "https://hackclub.slack.com/";

(() => {
  // Slack buttons copy the handle through the page's [data-copy] handler, then open the workspace,
  // the same way the Discord buttons do.
  document.querySelectorAll("[data-slack]").forEach((b) => b.addEventListener("click", () => {
    setTimeout(() => window.open(SLACK_URL, "_blank", "noopener"), 350);
  }));

  // Play the brand animation once per hover, keyboard focus or tap. No preventDefault, so links
  // and copy buttons keep working on touch.
  const play = (el) => {
    el.classList.remove("is-play");
    void el.offsetWidth;
    el.classList.add("is-play");
    clearTimeout(el._playT);
    el._playT = setTimeout(() => el.classList.remove("is-play"), 760);
  };
  document.querySelectorAll(".soc").forEach((el) => {
    el.addEventListener("pointerenter", (e) => { if (e.pointerType === "mouse") play(el); });
    el.addEventListener("pointerdown", (e) => { if (e.pointerType !== "mouse") play(el); });
    el.addEventListener("focusin", (e) => { if (e.target.matches(":focus-visible")) play(el); });
  });
})();
