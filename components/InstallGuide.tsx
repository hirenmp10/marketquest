import { Download, Smartphone } from "lucide-react";

export default function InstallGuide({
  standalone,
  install,
}: {
  standalone: boolean;
  install?: () => Promise<void>;
}) {
  if (standalone) {
    return (
      <p className="install-status">
        <Smartphone size={16} aria-hidden="true" /> Running as an installed app
      </p>
    );
  }

  return (
    <div className="install-options">
      {install && (
        <button type="button" className="secondary" onClick={install}>
          <Download size={16} aria-hidden="true" /> Install MarketQuest
        </button>
      )}
      <details className="install-guide">
        <summary>{install ? "Installation help" : "Install on your phone"}</summary>
        <p>
          <strong>Android:</strong> In Chrome, choose <b>Install app</b> from the
          browser menu. If you see <b>Add to Home screen</b>, choose <b>Install</b>
          {" "}when offered. Open the app from its new icon. The old Android
          launcher and a Chrome shortcut can still show browser controls.
        </p>
        <p>
          <strong>iPhone:</strong> In Safari, tap <b>Share</b>, then{" "}
          <b>Add to Home Screen</b>. Enable <b>Open as Web App</b> if offered.
          Open MarketQuest from the new icon.
        </p>
      </details>
    </div>
  );
}
