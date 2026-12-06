/**
 * Topology illustration for the high-side PMOS inrush calculator, shown above
 * the fields through the calculator's `headerHtml` slot. The drawing is a
 * self-contained inline SVG so it follows the page text colour and needs no
 * image request.
 */
export const PMOS_TOPOLOGY_SVG = `
<svg viewBox="0 0 760 400" role="img"
  aria-label="High-side PMOS inrush circuit: supply through a series resistor into the PMOS source, gate drive referenced to the source, and a drain load of series inductance, output capacitance, and static resistance."
  style="max-width:100%;height:auto;display:block;margin:0 auto 1rem;">
  <g fill="none" stroke="currentColor" stroke-width="2"
    stroke-linecap="round" stroke-linejoin="round">
    <!-- Supply and high rail -->
    <path d="M70 80 H140 M210 80 H440 M440 80 V130" />
    <path d="M70 80 V178 M70 222 V350" />
    <circle cx="70" cy="200" r="22" />
    <path d="M62 192 H78 M70 184 V208" stroke-width="1.6" />
    <rect x="140" y="70" width="70" height="20" rx="3" />

    <!-- Gate drive: source-referenced source, series resistor, gate capacitor -->
    <path d="M250 80 V122 M250 158 V180 M250 180 H280 M330 180 H370" />
    <circle cx="250" cy="140" r="18" />
    <path d="M244 137 H256 M250 133 V147" stroke-width="1.4" />
    <rect x="280" y="170" width="50" height="20" rx="3" />
    <path d="M355 80 V150 M355 160 V180" />
    <path d="M343 150 H367 M343 160 H367" stroke-width="2.6" />

    <!-- PMOS block and internal symbol -->
    <rect x="370" y="130" width="120" height="100" rx="10"
      style="fill:rgba(127,127,127,0.07)" />
    <path d="M370 180 H410" />
    <path d="M410 155 V205" stroke-width="3" />
    <path d="M425 145 V165 M425 170 V190 M425 195 V215" stroke-width="3" />
    <path d="M440 130 V145 H425 M440 215 V230 H425" />

    <!-- Drain load: current sense, inductor, output capacitor, static load -->
    <path d="M440 230 V280 H480" />
    <path d="M480 280 q10 -16 20 0 q10 -16 20 0 q10 -16 20 0 q10 -16 20 0"
      />
    <path d="M560 280 H610 H690" />
    <path d="M610 280 V315 M610 325 V350" />
    <path d="M598 315 H622 M598 325 H622" stroke-width="2.6" />
    <path d="M690 280 V310 M690 335 V350" />
    <rect x="681" y="310" width="18" height="25" rx="2" />
    <path d="M70 350 H690" />

    <!-- Ground -->
    <path d="M380 350 V362 M368 362 H392 M373 366 H387 M377 370 H383"
      stroke-width="1.6" />

    <!-- Measurement annotations -->
    <path d="M510 130 H530 M510 230 H530 M520 130 V230" stroke-width="1.5"
      stroke-dasharray="5 4" />
    <path d="M434 248 L446 248 L440 262 Z"
      fill="currentColor" stroke="none" opacity="0.85" />
    <circle cx="250" cy="80" r="3.5" fill="currentColor" stroke="none" />
    <circle cx="355" cy="80" r="3.5" fill="currentColor" stroke="none" />
    <circle cx="355" cy="180" r="3.5" fill="currentColor" stroke="none" />
    <circle cx="610" cy="280" r="3.5" fill="currentColor" stroke="none" />
    <circle cx="690" cy="280" r="3.5" fill="currentColor" stroke="none" />
  </g>

  <g fill="currentColor" font-size="13" font-family="inherit">
    <text x="95" y="205">V_SUPPLY</text>
    <text x="175" y="61" text-anchor="middle">R_supply</text>
    <text x="225" y="145" text-anchor="end">V_g(t)</text>
    <text x="305" y="161" text-anchor="middle">R_g</text>
    <text x="375" y="152">C_g</text>
    <text x="430" y="118" text-anchor="middle">Q1</text>
    <text x="454" y="158">PMOS</text>
    <text x="454" y="198" font-size="11">C_gd, C_ds</text>
    <text x="453" y="129">S</text>
    <text x="359" y="171" text-anchor="end">G</text>
    <text x="453" y="226">D</text>
    <text x="520" y="257" text-anchor="middle">L_load</text>
    <text x="632" y="323">C_out</text>
    <text x="706" y="325">R_load</text>
    <text x="610" y="264" text-anchor="middle" font-weight="600">V_OUT</text>
    <text x="466" y="258">I_D</text>
    <text x="536" y="185">V_SD</text>
    <text x="410" y="382" text-anchor="middle" font-size="11">0 V</text>
  </g>
</svg>
`;
