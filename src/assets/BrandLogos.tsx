import React from 'react';

export type LogoVariant =
  | 'emblem'
  | 'horizontal'
  | 'vertical'
  | 'mono_black'
  | 'gold_transparent'
  | 'app_icon'
  | 'sphere_pattern'
  | 'packaging_ornament';

interface BrandLogoProps {
  variant?: LogoVariant;
  className?: string;
  id?: string;
}

/**
 * Gradients reutilizados para garantir acabamento metálico dourado consistente (#C49343 -> #E5BD70).
 */
function GoldDefs({ prefix }: { prefix: string }) {
  return (
    <defs>
      <linearGradient id={`${prefix}-gold-grad`} x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stopColor="#E5BD70" />
        <stop offset="45%" stopColor="#C49343" />
        <stop offset="100%" stopColor="#9B6E24" />
      </linearGradient>
      <radialGradient id={`${prefix}-sphere-grad`} cx="35%" cy="30%" r="70%">
        <stop offset="0%" stopColor="#FFF1C9" />
        <stop offset="35%" stopColor="#E5BD70" />
        <stop offset="80%" stopColor="#C49343" />
        <stop offset="100%" stopColor="#7A5218" />
      </radialGradient>
    </defs>
  );
}

/**
 * Pulseira aberta icónica com cinco esferas graduadas (esfera central maior + duas de cada lado)
 * e monograma caligráfico VA inspirado diretamente na referência original do proprietário.
 */
function BraceletAndMonogram({
  strokeFill,
  sphereFill,
  monogramStroke,
}: {
  strokeFill: string;
  sphereFill: string;
  monogramStroke: string;
}) {
  return (
    <g>
      {/* Aro aberto da pulseira */}
      <path
        d="M 52 54 C 30 58, 28 84, 62 93 C 96 101, 144 101, 178 93 C 212 84, 210 58, 188 54"
        fill="none"
        stroke={strokeFill}
        strokeWidth="4.2"
        strokeLinecap="round"
      />
      {/* Terminais subtis da pulseira */}
      <circle cx="52" cy="54" r="2.2" fill={strokeFill} />
      <circle cx="188" cy="54" r="2.2" fill={strokeFill} />

      {/* Cinco esferas douradas: duas menores externas, duas médias, uma central proeminente */}
      <circle cx="78" cy="95" r="8.5" fill={sphereFill} />
      <circle cx="96" cy="98" r="9.5" fill={sphereFill} />
      <circle cx="120" cy="99" r="14.5" fill={sphereFill} />
      <circle cx="144" cy="98" r="9.5" fill={sphereFill} />
      <circle cx="162" cy="95" r="8.5" fill={sphereFill} />

      {/* Monograma caligráfico VA */}
      <path
        d="M 74 134 C 55 134, 48 158, 63 166 C 77 174, 92 152, 95 133 C 97 124, 90 120, 82 122 C 74 125, 70 132, 74 136 C 85 129, 98 128, 97 143 C 96 160, 84 176, 80 183 L 138 127 C 145 121, 150 124, 148 134 L 143 173 C 142 179, 146 181, 150 179"
        fill="none"
        stroke={monogramStroke}
        strokeWidth="5.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {/* Travessão elegante do A ligado ao V */}
      <path
        d="M 118 152 C 128 148, 139 149, 149 152 M 126 151 L 114 178 C 111 182, 107 180, 108 175"
        fill="none"
        stroke={monogramStroke}
        strokeWidth="4.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </g>
  );
}

export function BrandLogoSvg({ variant = 'vertical', className = 'h-12 w-auto', id }: BrandLogoProps) {
  const uid = React.useId().replace(/:/g, '');

  if (variant === 'emblem') {
    return (
      <svg
        id={id}
        viewBox="0 0 240 220"
        className={className}
        role="img"
        aria-label="Símbolo VA VASS-ACESSÓRIOS"
      >
        <GoldDefs prefix={uid} />
        <BraceletAndMonogram
          strokeFill={`url(#${uid}-gold-grad)`}
          sphereFill={`url(#${uid}-sphere-grad)`}
          monogramStroke={`url(#${uid}-gold-grad)`}
        />
      </svg>
    );
  }

  if (variant === 'horizontal') {
    return (
      <svg
        id={id}
        viewBox="0 0 560 150"
        className={className}
        role="img"
        aria-label="VASS-ACESSÓRIOS — Venda de Bijuterias"
      >
        <GoldDefs prefix={uid} />
        <g transform="translate(8, -12) scale(0.72)">
          <BraceletAndMonogram
            strokeFill={`url(#${uid}-gold-grad)`}
            sphereFill={`url(#${uid}-sphere-grad)`}
            monogramStroke={`url(#${uid}-gold-grad)`}
          />
        </g>
        <text
          x="196"
          y="78"
          fill="#11100F"
          fontFamily="'Playfair Display', Georgia, serif"
          fontSize="38"
          fontStyle="italic"
          fontWeight="600"
          letterSpacing="0.5"
        >
          Vass-Acessórios
        </text>
        <text
          x="198"
          y="108"
          fill="#C49343"
          fontFamily="'Inter', sans-serif"
          fontSize="12.5"
          fontWeight="600"
          letterSpacing="5.5"
        >
          VENDA DE BIJUTERIAS
        </text>
      </svg>
    );
  }

  if (variant === 'vertical') {
    return (
      <svg
        id={id}
        viewBox="0 0 360 320"
        className={className}
        role="img"
        aria-label="VASS-ACESSÓRIOS Logótipo Vertical"
      >
        <GoldDefs prefix={uid} />
        <g transform="translate(60, 0)">
          <BraceletAndMonogram
            strokeFill={`url(#${uid}-gold-grad)`}
            sphereFill={`url(#${uid}-sphere-grad)`}
            monogramStroke={`url(#${uid}-gold-grad)`}
          />
        </g>
        <text
          x="180"
          y="240"
          textAnchor="middle"
          fill={`url(#${uid}-gold-grad)`}
          fontFamily="'Playfair Display', Georgia, serif"
          fontSize="40"
          fontStyle="italic"
          fontWeight="600"
        >
          Vass-Acessórios
        </text>
        <text
          x="180"
          y="276"
          textAnchor="middle"
          fill="#C49343"
          fontFamily="'Inter', sans-serif"
          fontSize="12.5"
          fontWeight="600"
          letterSpacing="5.5"
        >
          VENDA DE BIJUTERIAS
        </text>
      </svg>
    );
  }

  if (variant === 'mono_black') {
    return (
      <svg
        id={id}
        viewBox="0 0 360 320"
        className={className}
        role="img"
        aria-label="VASS-ACESSÓRIOS Versão Monocromática Preta"
      >
        <g transform="translate(60, 0)">
          <BraceletAndMonogram
            strokeFill="#11100F"
            sphereFill="#11100F"
            monogramStroke="#11100F"
          />
        </g>
        <text
          x="180"
          y="240"
          textAnchor="middle"
          fill="#11100F"
          fontFamily="'Playfair Display', Georgia, serif"
          fontSize="40"
          fontStyle="italic"
          fontWeight="600"
        >
          Vass-Acessórios
        </text>
        <text
          x="180"
          y="276"
          textAnchor="middle"
          fill="#11100F"
          fontFamily="'Inter', sans-serif"
          fontSize="12.5"
          fontWeight="600"
          letterSpacing="5.5"
        >
          VENDA DE BIJUTERIAS
        </text>
      </svg>
    );
  }

  if (variant === 'gold_transparent') {
    return (
      <svg
        id={id}
        viewBox="0 0 360 320"
        className={className}
        role="img"
        aria-label="VASS-ACESSÓRIOS Versão Dourada Transparente"
      >
        <GoldDefs prefix={uid} />
        <g transform="translate(60, 0)">
          <BraceletAndMonogram
            strokeFill={`url(#${uid}-gold-grad)`}
            sphereFill={`url(#${uid}-sphere-grad)`}
            monogramStroke={`url(#${uid}-gold-grad)`}
          />
        </g>
        <text
          x="180"
          y="240"
          textAnchor="middle"
          fill={`url(#${uid}-gold-grad)`}
          fontFamily="'Playfair Display', Georgia, serif"
          fontSize="40"
          fontStyle="italic"
          fontWeight="600"
        >
          Vass-Acessórios
        </text>
        <text
          x="180"
          y="276"
          textAnchor="middle"
          fill="#E5BD70"
          fontFamily="'Inter', sans-serif"
          fontSize="12.5"
          fontWeight="600"
          letterSpacing="5.5"
        >
          VENDA DE BIJUTERIAS
        </text>
      </svg>
    );
  }

  if (variant === 'app_icon') {
    return (
      <svg
        id={id}
        viewBox="0 0 240 240"
        className={className}
        role="img"
        aria-label="Ícone quadrado VASS-ACESSÓRIOS"
      >
        <GoldDefs prefix={uid} />
        <rect x="0" y="0" width="240" height="240" rx="44" fill="#11100F" />
        <rect
          x="14"
          y="14"
          width="212"
          height="212"
          rx="34"
          fill="none"
          stroke={`url(#${uid}-gold-grad)`}
          strokeWidth="1.5"
          strokeOpacity="0.65"
        />
        <g transform="translate(0, 8)">
          <BraceletAndMonogram
            strokeFill={`url(#${uid}-gold-grad)`}
            sphereFill={`url(#${uid}-sphere-grad)`}
            monogramStroke={`url(#${uid}-gold-grad)`}
          />
        </g>
      </svg>
    );
  }

  if (variant === 'sphere_pattern') {
    return (
      <svg
        id={id}
        viewBox="0 0 320 200"
        className={className}
        role="img"
        aria-label="Padrão decorativo de esferas douradas"
      >
        <GoldDefs prefix={uid} />
        <pattern
          id={`${uid}-spheres`}
          width="80"
          height="60"
          patternUnits="userSpaceOnUse"
        >
          <path
            d="M 8 30 Q 40 44, 72 30"
            fill="none"
            stroke="#C49343"
            strokeOpacity="0.35"
            strokeWidth="1.2"
          />
          <circle cx="24" cy="34" r="3" fill={`url(#${uid}-sphere-grad)`} />
          <circle cx="32" cy="36" r="3.6" fill={`url(#${uid}-sphere-grad)`} />
          <circle cx="40" cy="37" r="5.2" fill={`url(#${uid}-sphere-grad)`} />
          <circle cx="48" cy="36" r="3.6" fill={`url(#${uid}-sphere-grad)`} />
          <circle cx="56" cy="34" r="3" fill={`url(#${uid}-sphere-grad)`} />
        </pattern>
        <rect width="320" height="200" fill="#FAF5EF" />
        <rect width="320" height="200" fill={`url(#${uid}-spheres)`} />
      </svg>
    );
  }

  return (
    <svg
      id={id}
      viewBox="0 0 360 220"
      className={className}
      role="img"
      aria-label="Elementos ornamentais para embalagens VASS-ACESSÓRIOS"
    >
      <GoldDefs prefix={uid} />
      <rect x="12" y="12" width="336" height="196" rx="6" fill="#FAF5EF" stroke="#C49343" strokeWidth="1.5" />
      <rect x="20" y="20" width="320" height="180" rx="3" fill="none" stroke="#E5BD70" strokeWidth="0.9" strokeDasharray="4 3" />
      {/* Cantoneiras ornamentais */}
      <path d="M 20 44 L 20 20 L 44 20 M 316 20 L 340 20 L 340 44 M 20 176 L 20 200 L 44 200 M 316 200 L 340 200 L 340 176" fill="none" stroke="#C49343" strokeWidth="2.2" />
      {/* Selo central */}
      <circle cx="180" cy="110" r="54" fill="#11100F" stroke={`url(#${uid}-gold-grad)`} strokeWidth="2" />
      <g transform="translate(108, 42) scale(0.6)">
        <BraceletAndMonogram
          strokeFill={`url(#${uid}-gold-grad)`}
          sphereFill={`url(#${uid}-sphere-grad)`}
          monogramStroke={`url(#${uid}-gold-grad)`}
        />
      </g>
      <text
        x="180"
        y="186"
        textAnchor="middle"
        fill="#50382D"
        fontFamily="'Cormorant Garamond', Georgia, serif"
        fontSize="13"
        fontStyle="italic"
      >
        Elegância em cada detalhe · Caála, Huambo
      </text>
    </svg>
  );
}

export function downloadSvgById(elementId: string, filename: string): void {
  const node = document.getElementById(elementId);
  if (!node) return;
  const serializer = new XMLSerializer();
  const source = `<?xml version="1.0" encoding="UTF-8"?>\n${serializer.serializeToString(node)}`;
  const blob = new Blob([source], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}
