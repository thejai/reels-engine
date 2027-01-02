import { spring, useCurrentFrame, useVideoConfig } from "remotion";
import { Caption } from "../../../components/Caption";
import { Bookmark, CommentBubble } from "../../../components/icons";
import { SceneShell } from "../../../components/SceneShell";
import { theme } from "../../../lib/theme";
import { sugarCrashScript as s } from "../script";

export const Cta: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const bubble = spring({ frame, fps, config: { damping: 11 } });
  const typed = s.cta.keyword.slice(0, Math.max(0, Math.floor((frame - 10) / 4)));
  const save = spring({ frame: frame - 50, fps, config: { damping: 12 } });

  return (
    <SceneShell>
      <div style={{ position: "absolute", top: 300, left: 0, right: 0, display: "flex", justifyContent: "center" }}>
        <div style={{ position: "relative", width: 420, height: 420, transform: `scale(${bubble})` }}>
          <CommentBubble size={420} />
          <div
            style={{
              position: "absolute",
              inset: 0,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              paddingBottom: 40,
              fontFamily: theme.font,
              fontWeight: 900,
              fontSize: 110,
              letterSpacing: "0.04em",
              color: theme.yellow,
            }}
          >
            {typed}
            <span style={{ opacity: frame % 16 < 8 ? 1 : 0, color: theme.white }}>|</span>
          </div>
        </div>
      </div>
      <div style={{ position: "absolute", top: 780, left: 60, right: 60 }}>
        <Caption text={s.cta.line1} delay={6} fontSize={104} weight={900} />
      </div>
      <div style={{ position: "absolute", top: 910, left: 60, right: 60 }}>
        <Caption text={s.cta.line2} delay={14} fontSize={64} weight={700} color={theme.muted} />
      </div>
      <div
        style={{
          position: "absolute",
          top: 1090,
          left: 60,
          right: 60,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          gap: 24,
          opacity: save,
          transform: `translateY(${(1 - save) * 40}px)`,
        }}
      >
        <Bookmark size={80} />
        <Caption text={s.cta.line3} delay={52} fontSize={62} weight={800} highlightColor={theme.lilac} />
      </div>
      <div
        style={{
          position: "absolute",
          top: 1330,
          left: 90,
          right: 90,
          padding: "22px 30px",
          borderRadius: 24,
          background: "rgba(0,0,0,0.35)",
          border: `2px solid ${theme.cardBorder}`,
          textAlign: "center",
          fontFamily: theme.font,
          fontWeight: 600,
          fontSize: 34,
          lineHeight: 1.3,
          color: theme.muted,
        }}
      >
        {s.cta.disclaimer}
      </div>
    </SceneShell>
  );
};
