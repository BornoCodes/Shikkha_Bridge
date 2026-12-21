import { useId } from "react";

const colors: Record<string, [string, string, string]> = {
  neem: ["#406650", "#77945b", "#c5d18c"],
  mango: ["#315b42", "#718a43", "#e3b24e"],
  banyan: ["#2e5741", "#829350", "#c2a760"],
  coconut: ["#36694c", "#8ca45b", "#e6c37e"],
  kadam: ["#526f45", "#8c9c52", "#e9b84d"],
  krishnachura: ["#485e42", "#8d4c48", "#dc7156"],
  palash: ["#5a6c48", "#b26344", "#ea9a52"],
};

export function TreeArt({
  species,
  stage,
}: {
  species: string;
  stage: number;
}) {
  const [dark, light, fruit] = colors[species] ?? colors.neem;
  const tuft = stage <= 2;
  const size = [0, 0.24, 0.37, 0.53, 0.68, 0.83, 0.96, 1][stage];
  return (
    <svg viewBox="0 0 160 172" aria-hidden="true" className="forest-tree-art">
      <ellipse
        cx="80"
        cy="159"
        rx={stage ? 38 : 15}
        ry="6"
        fill="#344c37"
        opacity=".13"
      />
      {stage === 0 ? (
        <g>
          <path
            d="M67 152Q80 142 92 151M68 156Q80 163 93 155"
            fill="none"
            stroke="#805a3c"
            strokeWidth="2"
            strokeDasharray="3 3"
          />
          <ellipse
            cx="79"
            cy="152"
            rx="6"
            ry="4"
            transform="rotate(-28 79 152)"
            fill="#9d6744"
          />
        </g>
      ) : (
        <g
          transform={`translate(${80 * (1 - size)} ${154 * (1 - size)}) scale(${size})`}
        >
          {tuft ? (
            <>
              <path
                d="M81 154Q85 105 78 48"
                fill="none"
                stroke={dark}
                strokeWidth="6"
                strokeLinecap="round"
              />
              <path
                d="M78 100Q37 108 25 69Q63 65 78 100M80 89Q94 46 132 48Q125 84 80 89"
                fill={light}
                stroke={dark}
                strokeWidth="2"
              />
              {stage === 2 && (
                <path
                  d="M79 73Q82 28 105 23Q111 48 79 73"
                  fill={fruit}
                  stroke={dark}
                  strokeWidth="2"
                />
              )}
            </>
          ) : (
            <>
              <path
                d={
                  species === "coconut"
                    ? "M68 156Q84 115 83 57L90 54Q94 115 82 156Z"
                    : "M62 156Q76 144 74 106L56 71 63 66 80 91 91 54 100 58 88 103Q86 141 98 156Z"
                }
                fill="#805d42"
                stroke="#543e2c"
                strokeWidth="2"
              />
              {species === "coconut" ? (
                <g
                  fill={dark}
                  stroke={light}
                  strokeWidth="2"
                  strokeLinejoin="round"
                >
                  <path d="M87 57Q72 15 16 27Q63 31 87 57M87 57Q51 42 26 75Q72 57 87 57M87 57Q35 58 49 109Q61 78 87 57M87 57Q109 14 145 27Q112 38 87 57M87 57Q135 47 151 76Q103 62 87 57M87 57Q135 64 133 108Q112 74 87 57" />
                </g>
              ) : (
                <g fill={dark} stroke={light} strokeWidth="2">
                  {species === "banyan" && (
                    <path
                      d="M37 72Q38 119 31 147M47 70Q43 116 47 148M119 73Q122 109 126 148"
                      fill="none"
                      stroke="#805d42"
                      strokeWidth="3"
                    />
                  )}
                  <path
                    d={
                      {
                        neem: "M24 103Q4 83 28 69Q12 46 43 44Q45 24 65 27Q79 7 96 27Q128 24 127 44Q153 56 134 74Q156 88 129 101Q106 118 81 103Q51 123 24 103Z",
                        mango:
                          "M10 89Q2 60 26 57Q31 26 61 31Q86 10 111 30Q140 33 141 56Q158 74 141 103Q119 119 85 109Q48 126 10 89Z",
                        banyan:
                          "M3 76Q11 46 36 45Q39 30 69 32Q83 15 102 34Q133 34 140 53Q160 62 154 84Q142 113 116 97Q90 113 68 95Q34 109 3 76Z",
                        kadam:
                          "M36 105Q14 91 25 70Q9 43 34 30Q41 9 68 19Q79 4 100 18Q124 15 126 40Q147 62 129 77Q129 108 98 104Q72 124 36 105Z",
                        krishnachura:
                          "M4 78Q10 57 36 57Q40 38 69 47Q94 30 115 43Q143 37 156 64Q158 88 130 91Q103 110 82 92Q53 107 34 94Q14 101 4 78Z",
                        palash:
                          "M34 105Q9 89 33 69Q22 48 48 37Q47 15 67 17Q83 5 95 25Q125 22 124 46Q144 64 129 81Q138 106 114 109Q84 120 72 104Q50 121 34 105Z",
                      }[species]
                    }
                  />
                  <path
                    d="M29 81Q57 56 82 78Q106 53 132 70M43 58Q61 39 78 55M85 45Q103 31 121 54M58 94Q83 87 102 96"
                    fill="none"
                    strokeDasharray="3 4"
                    strokeLinecap="round"
                  />
                </g>
              )}
              {stage >= 5 &&
                [
                  [65, 57],
                  [99, 66],
                  [47, 79],
                  [107, 87],
                  [79, 37],
                  [83, 90],
                ]
                  .slice(0, stage - 1)
                  .map(([x, y], i) =>
                    species === "coconut" ? (
                      <circle
                        key={i}
                        cx={80 + (i % 3) * 7}
                        cy={59 + Math.floor(i / 3) * 6}
                        r="4"
                        fill={fruit}
                      />
                    ) : (
                      <path
                        key={i}
                        d={`M${x - 4} ${y}q4-7 8 0q-4 8-8 0`}
                        fill={fruit}
                      />
                    ),
                  )}
              {stage === 7 && (
                <path
                  d="M56 155Q80 163 105 153"
                  fill="none"
                  stroke={fruit}
                  strokeWidth="3"
                  strokeDasharray="2 5"
                />
              )}
            </>
          )}
        </g>
      )}
    </svg>
  );
}

export function ForestLandscape() {
  const pattern = useId();
  return (
    <svg
      className="forest-landscape"
      viewBox="0 0 900 400"
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      <defs>
        <pattern
          id={pattern}
          width="74"
          height="38"
          patternUnits="userSpaceOnUse"
        >
          <path
            d="M8 21q8-10 16 0q-8 9-16 0m40 3 5-5 5 5-5 5z"
            fill="none"
            stroke="#74896a"
            strokeOpacity=".42"
            strokeWidth="1.3"
            strokeDasharray="1.8 2"
          />
        </pattern>
      </defs>
      <path d="M0 0H900V400H0Z" fill="#ebe4c9" />
      <circle cx="715" cy="79" r="31" fill="#e4b95c" />
      <circle
        cx="715"
        cy="79"
        r="39"
        fill="none"
        stroke="#a26c4e"
        strokeDasharray="3 4"
      />
      <path
        d="M0 183Q123 60 255 132T496 127T721 142T900 127V400H0Z"
        fill="#cbd0a0"
      />
      <path
        d="M0 229Q165 160 298 194T535 190T746 188T900 167V400H0Z"
        fill="#b5bc87"
      />
      <path d="M0 249Q200 205 364 227T657 222T900 229V400H0Z" fill="#d6d6ac" />
      <path
        d="M0 240Q190 199 365 219T664 216T900 223"
        fill="none"
        stroke="#718a64"
        strokeWidth="2"
        strokeDasharray="4 6"
      />
      <path d="M0 233H900V400H0Z" fill={`url(#${pattern})`} />
      <path
        d="M332 75q9-11 18 0q8-12 17 0m-86 39q7-9 14 0q6-9 14 0"
        fill="none"
        stroke="#73846c"
        strokeWidth="2.5"
        strokeLinecap="round"
      />
      <path
        d="M0 378q30-13 60 0t60 0t60 0t60 0t60 0t60 0t60 0t60 0t60 0t60 0t60 0t60 0t60 0t60 0t60 0"
        fill="none"
        stroke="#80634a"
        strokeWidth="1.6"
        strokeDasharray="3 5"
      />
      {[52, 151, 302, 565, 737, 858].map((x, i) => (
        <g key={x} transform={`translate(${x} ${i % 2 ? 338 : 303})`}>
          <path
            d="M0 0q-10-13-16-8q5 11 16 8m0 0q8-19 16-19q2 11-16 19m0 0 1-17"
            fill="none"
            stroke="#486a4b"
            strokeWidth="1.5"
          />
          <path
            d="M-5-17q0-7 6-2q4-5 6 0q0 6-6 7z"
            fill={i % 2 ? "#bb765f" : "#d4a64f"}
          />
        </g>
      ))}
    </svg>
  );
}
