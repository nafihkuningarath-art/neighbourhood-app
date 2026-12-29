import { WelcomeLogo } from "@/components/WelcomeLogo";

/**
 * Shown only inside the installed app, right after the phone's own start screen. It uses the same
 * colour as that start screen, so the logo seems to come alive and build itself. Pure CSS: it fades
 * away by itself, and a normal browser never sees it.
 */
export function SplashIntro() {
  return (
    <div aria-hidden className="splash-intro">
      <div className="w-full px-8">
        <WelcomeLogo lazy />
      </div>
    </div>
  );
}
