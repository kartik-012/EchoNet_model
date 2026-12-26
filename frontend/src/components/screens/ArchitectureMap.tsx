import React from "react";
import { layers } from "./Network";

const stages = [
  // center, width, height, depth in hundredths of the viewport
  [13, 16, 16, 17],
  [31, 5, 12, 11],
  [44, 8, 13.5, 12],
  [60, 8.8, 14, 13],
  [74, 6, 10, 8],
  [85, 4.6, 7.3, 6],
  [95, 4.4, 4.4, 0],
];
export function ArchitectureMap({
  index,
  zoom,
  rotation,
  select,
}: {
  index: number;
  zoom: number;
  rotation: number;
  select: (i: number) => void;
}) {
  return (
    <div className="atlas">
      <div className="stage-world" style={{ transform: "scale(" + zoom + ") rotateY(" + rotation + "deg)" }}>
        <svg viewBox="0 0 1000 300" preserveAspectRatio="none" aria-hidden="true">
          {Array.from({ length: 15 }, (_, i) => (
            <path
              key={i}
              d={stages
                .map(([x, , h], j) => {
                  const y = 150 + j * 5,
                    spread = (i - 7) * h * 0.54;
                  return j === 0
                    ? "M" + x * 10 + " " + (y + spread)
                    : " Q" +
                        (stages[j - 1][0] + x) * 5 +
                        " " +
                        (y - spread * 0.9) +
                        " " +
                        x * 10 +
                        " " +
                        (y + spread);
                })
                .join("")}
              style={{ animationDelay: -i * 0.16 + "s" }}
            />
          ))}
          {[0,1,2].map(i => <circle key={i} className="data-packet" r="3.2" cx="130" cy="150"
            fill="#9deaff" style={{animationDelay:-i*.95+"s"}}/>)}
        </svg>
        {stages.map(([x, w, h, d], i) => (
          <button
            key={i}
            aria-pressed={index === i}
            onClick={() => select(i)}
            style={
              {
                left: x + "%",
                top: 15 + i * 0.5 + "cqw",
                width: w + "cqw",
                height: h + "cqw",
                "--depth": d + "cqw",
                "--half": d / 2 + "cqw",
                "--layer": i,
              } as React.CSSProperties
            }
          >
            <span className="pillar">{layers[i]}</span>
            {i === 6 ? (
              <span className="orb" />
            ) : (
              <span className="tensor">
                {!i ? (
                  Array.from({ length: 10 }, (_, j) => (
                    <img
                      key={j}
                      alt=""
                      src="/thumb_original_frame.png"
                      style={{ transform: "translateZ(" + (j / 9 - 0.5) * d + "cqw)" }}
                    />
                  ))
                ) : (
                  <>
                    <i className="front" />
                    <i className="side" />
                    <i className="lid" />
                    <i className="back" />
                    <i className="left-side" />
                  </>
                )}
              </span>
            )}
            <span className="reflection" />
          </button>
        ))}
      </div>
    </div>
  );
}

export function BlockDiagram({ index }: { index: number }) {
  const residual = index >= 2 && index <= 5;
  const labels = residual
    ? ["Conv 3D", "BN", "ReLU", "Conv 3D", "BN"]
    : index === 0
      ? ["RGB", "Resize", "32 frames"]
      : index === 1
        ? ["Conv 3D", "BN", "ReLU"]
        : ["Pool", "Linear", "LVEF"];
  const step = (residual ? 230 : 276) / labels.length;
  return (
    <svg
      key={index} className="block-diagram"
      viewBox="0 0 300 98"
      aria-label={residual ? "Residual connection" : layers[index]}
    >
      <path d="M10 63H290" stroke="#c2a2ff" strokeWidth="2" />
      {residual && (
        <>
          <path
            d="M20 63V38Q20 24 34 24H247Q262 24 262 38V63"
            stroke="#bc96ff"
            strokeWidth="1.6"
            fill="none"
          />
          <text x="142" y="16">
            Skip connection
          </text>
          <circle cx="262" cy="63" r="9" fill="#38274e" stroke="#c29bff" />
          <text x="262" y="66">
            +
          </text>
        </>
      )}
      {[10, 290].map((x) => (
        <circle key={x} cx={x} cy="63" r="5" fill="#b386ff" />
      ))}
      {labels.map((label, i) => (
        <g key={i} transform={"translate(" + (residual ? 27 + i * step : 17 + i * step) + ",46)"}>
          <rect width={step - 8} height="34" rx="5" fill="#28213e" stroke="#886cb7" />
          <text x={step / 2 - 4} y={label === "Conv 3D" ? 14 : 20}>
            {label}
          </text>
          {label === "Conv 3D" && (
            <text x={step / 2 - 4} y="25">
              {residual ? "3×3×3" : "3×7×7"}
            </text>
          )}
        </g>
      ))}
    </svg>
  );
}
