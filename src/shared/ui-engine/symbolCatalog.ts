export type CircuitSymbolCategory =
  | 'passive'
  | 'source'
  | 'diode_switch'
  | 'active'
  | 'logic'
  | 'rail_annotation'

export interface CircuitSymbolMeta {
  kind: CircuitSymbolKind
  label: string
  category: CircuitSymbolCategory
  pins: string
  desc: string
}

export const CIRCUIT_SYMBOL_KINDS = [
  // Passive (7)
  'resistor',
  'potentiometer',
  'var_resistor',
  'capacitor',
  'capacitor_pol',
  'inductor',
  'fuse',
  // Independent & Controlled Sources (8)
  'vsource',
  'vsource_dc',
  'vsource_ac',
  'isource',
  'vcvs',
  'vccs',
  'ccvs',
  'cccs',
  // Diodes & Switch (5)
  'diode',
  'zener',
  'led',
  'schottky',
  'switch',
  // Active 3/multi-terminal (8)
  'npn',
  'pnp',
  'nmos',
  'pmos',
  'njfet',
  'pjfet',
  'opamp',
  'transformer',
  // Digital Logic Gates (6)
  'gate_and',
  'gate_or',
  'gate_not',
  'gate_nand',
  'gate_nor',
  'gate_xor',
  // Rails, Nodes, Wires, Meters & Annotations (10)
  'ground',
  'vcc',
  'vee',
  'terminal',
  'node',
  'wire',
  'meter',
  'arrow',
  'label',
  'box'
] as const

export type CircuitSymbolKind = (typeof CIRCUIT_SYMBOL_KINDS)[number]

export const CIRCUIT_CATEGORY_LABELS: Record<CircuitSymbolCategory, string> = {
  passive: '无源元件',
  source: '独立与受控源',
  diode_switch: '二极管与开关',
  active: '有源器件与变压器',
  logic: '数字逻辑门',
  rail_annotation: '电源轨 / 仪表 / 标注'
}

export const CIRCUIT_SYMBOL_META: CircuitSymbolMeta[] = [
  // Passive
  { kind: 'resistor', label: '电阻', category: 'passive', pins: 'from → to', desc: '支持 IEC 矩形 / IEEE 锯齿双标准' },
  { kind: 'potentiometer', label: '电位器', category: 'passive', pins: 'from → to', desc: '带滑动抽头箭头的可调电阻' },
  { kind: 'var_resistor', label: '可变电阻', category: 'passive', pins: 'from → to', desc: '45° 斜箭可调阻值符号' },
  { kind: 'capacitor', label: '无极性电容', category: 'passive', pins: 'from → to', desc: '双平行等长极板' },
  { kind: 'capacitor_pol', label: '电解电容', category: 'passive', pins: 'from(+) → to(−)', desc: '带极性标示与微弯负极弧板' },
  { kind: 'inductor', label: '电感', category: 'passive', pins: 'from → to', desc: '4 匝圆弧线圈（可选铁芯 core）' },
  { kind: 'fuse', label: '熔断器', category: 'passive', pins: 'from → to', desc: '矩形本体贯通熔丝保护' },
  // Sources
  { kind: 'vsource', label: '通用电压源', category: 'source', pins: 'from(+) → to(−)', desc: '圆形 +/− 独立电压源' },
  { kind: 'vsource_dc', label: '直流电池源', category: 'source', pins: 'from(+) → to(−)', desc: '长细正极 / 短粗负极电池' },
  { kind: 'vsource_ac', label: '交流电压源', category: 'source', pins: 'from → to', desc: '圆内标准正弦波交流源' },
  { kind: 'isource', label: '独立电流源', category: 'source', pins: 'from → to', desc: '圆内箭头沿 from→to 指向' },
  { kind: 'vcvs', label: '压控电压源', category: 'source', pins: 'from(+) → to(−)', desc: '菱形受控源（μu 等）' },
  { kind: 'vccs', label: '压控电流源', category: 'source', pins: 'from → to', desc: '菱形受控源（gm·ugs）' },
  { kind: 'ccvs', label: '流控电压源', category: 'source', pins: 'from(+) → to(−)', desc: '菱形受控源（rm·ib）' },
  { kind: 'cccs', label: '流控电流源', category: 'source', pins: 'from → to', desc: '菱形受控源（β·ib）' },
  // Diodes & switch
  { kind: 'diode', label: '二极管', category: 'diode_switch', pins: 'from(A) → to(K)', desc: '标准整流二极管' },
  { kind: 'zener', label: '稳压管', category: 'diode_switch', pins: 'from(A) → to(K)', desc: 'Z 形阴极翼稳压二极管' },
  { kind: 'led', label: '发光二极管', category: 'diode_switch', pins: 'from(A) → to(K)', desc: '带双外射光箭 LED' },
  { kind: 'schottky', label: '肖特基二极管', category: 'diode_switch', pins: 'from(A) → to(K)', desc: 'S 形钩阴极快速二极管' },
  { kind: 'switch', label: '开关', category: 'diode_switch', pins: 'from → to', desc: '支持 closed: true/false' },
  // Active
  { kind: 'npn', label: 'NPN 三极管', category: 'active', pins: '锚点[x,y] B[x−1,y] C[x,y−1] E[x,y+1]', desc: '发射极箭头向外' },
  { kind: 'pnp', label: 'PNP 三极管', category: 'active', pins: '锚点[x,y] B[x−1,y] C[x,y−1] E[x,y+1]', desc: '发射极箭头向内' },
  { kind: 'nmos', label: 'N 沟道 MOSFET', category: 'active', pins: '锚点[x,y] G[x−1,y] D[x,y−1] S[x,y+1]', desc: '增强型绝缘栅，箭头指沟道' },
  { kind: 'pmos', label: 'P 沟道 MOSFET', category: 'active', pins: '锚点[x,y] G[x−1,y] D[x,y−1] S[x,y+1]', desc: '增强型绝缘栅，箭头背沟道' },
  { kind: 'njfet', label: 'N 沟道 JFET', category: 'active', pins: '锚点[x,y] G[x−1,y] D[x,y−1] S[x,y+1]', desc: '连续沟道，栅极箭头向内' },
  { kind: 'pjfet', label: 'P 沟道 JFET', category: 'active', pins: '锚点[x,y] G[x−1,y] D[x,y−1] S[x,y+1]', desc: '连续沟道，栅极箭头向外' },
  { kind: 'opamp', label: '运算放大器', category: 'active', pins: '锚点[x,y] 输入[x−1,y±0.5] 输出[x+1,y]', desc: '支持 inverted 翻转 +/−' },
  { kind: 'transformer', label: '变压器', category: 'active', pins: '锚点[x,y] 左[x−1,y±0.5] 右[x+1,y±0.5]', desc: '双绕组磁芯 + 同名端圆点' },
  // Logic gates
  { kind: 'gate_and', label: '与门 AND', category: 'logic', pins: '输入[x−1,y±0.5] 输出[x+1,y]', desc: '标准 D 形与门' },
  { kind: 'gate_or', label: '或门 OR', category: 'logic', pins: '输入[x−1,y±0.5] 输出[x+1,y]', desc: '曲面输入或门' },
  { kind: 'gate_not', label: '非门 NOT', category: 'logic', pins: '输入[x−1,y] 输出[x+1,y]', desc: '反相三角 + 气泡' },
  { kind: 'gate_nand', label: '与非门 NAND', category: 'logic', pins: '输入[x−1,y±0.5] 输出[x+1,y]', desc: '与门加反相气泡' },
  { kind: 'gate_nor', label: '或非门 NOR', category: 'logic', pins: '输入[x−1,y±0.5] 输出[x+1,y]', desc: '或门加反相气泡' },
  { kind: 'gate_xor', label: '异或门 XOR', category: 'logic', pins: '输入[x−1,y±0.5] 输出[x+1,y]', desc: '双弧输入异或门' },
  // Rails & annotations
  { kind: 'ground', label: '参考地 GND', category: 'rail_annotation', pins: 'from', desc: '三横杠标准接地符号' },
  { kind: 'vcc', label: '正电源轨 VCC', category: 'rail_annotation', pins: 'from', desc: '向上电源母线 + 默认 +V_CC' },
  { kind: 'vee', label: '负电源轨 VEE', category: 'rail_annotation', pins: 'from', desc: '向下电源母线 + 默认 −V_EE' },
  { kind: 'terminal', label: '端口圆环', category: 'rail_annotation', pins: 'from', desc: '输入/输出空心端子' },
  { kind: 'node', label: '电气节点', category: 'rail_annotation', pins: 'from', desc: '实心交点圆' },
  { kind: 'wire', label: '导线/折线', category: 'rail_annotation', pins: 'from→to 或 points[]', desc: '支持 dashed 虚线反馈支路' },
  { kind: 'meter', label: '电表 (V/A)', category: 'rail_annotation', pins: 'from → to', desc: '圆形测量仪表（label 指定 V/A）' },
  { kind: 'arrow', label: '方向箭头', category: 'rail_annotation', pins: 'from → to', desc: '电流/信号参考方向指示' },
  { kind: 'label', label: '文本标注', category: 'rail_annotation', pins: 'from', desc: '支持下标与希腊字母' },
  { kind: 'box', label: '分区虚线框', category: 'rail_annotation', pins: 'from → to', desc: '子电路级联分区高亮框' }
]

export const BLOCK_NODE_KINDS = [
  'block',
  'sum',
  'gain',
  'branch',
  'io',
  'database',
  'cloud',
  'mcu',
  'sensor',
  'actuator',
  'mux',
  'group'
] as const

export type BlockNodeKind = (typeof BLOCK_NODE_KINDS)[number]

export const BLOCK_NODE_META: Array<{
  kind: BlockNodeKind
  label: string
  desc: string
}> = [
  { kind: 'block', label: '功能模块', desc: '通用圆角传递函数 / 子系统方块' },
  { kind: 'sum', label: '求和/比较点', desc: '闭环反馈十字圆点（支持 +/−）' },
  { kind: 'gain', label: '增益/放大级', desc: '向右/向下三角形增益环节' },
  { kind: 'branch', label: '信号引出点', desc: '实心分流小圆点' },
  { kind: 'io', label: '输入/输出端口', desc: '平行四边形 I/O 信号接口' },
  { kind: 'database', label: '存储/数据库', desc: '双弧圆柱体存储模块' },
  { kind: 'cloud', label: '云端/网络', desc: '平滑云朵远程服务节点' },
  { kind: 'mcu', label: 'MCU / 处理器', desc: '带四周引脚刻度的主控芯片' },
  { kind: 'sensor', label: '传感器', desc: '左侧波纹感知前端模块' },
  { kind: 'actuator', label: '执行器', desc: '双边加强框输出执行机构' },
  { kind: 'mux', label: '选择器 MUX', desc: '梯形多路复用/切换单元' },
  { kind: 'group', label: '子系统分组框', desc: '虚线包围多个关联模块' }
]

export interface SymbolTableEntry {
  symbolId?: CircuitSymbolKind
  latex?: string
  symbol?: string
  name: string
  meaning: string
  unit?: string
}

export const SYMBOL_TABLE_PRESET_LABELS = {
  circuit: '电路元件图例',
  feedback: '负反馈与控制符号',
  greek: '常用希腊字母',
  math: '常用数学算符',
  logic: '数字逻辑符号',
  units: '电子工程单位'
} as const

export type SymbolTablePreset = keyof typeof SYMBOL_TABLE_PRESET_LABELS

export const SYMBOL_TABLE_PRESETS: Record<SymbolTablePreset, SymbolTableEntry[]> = {
  circuit: [
    { symbolId: 'resistor', name: '电阻', meaning: '限流、分压、阻抗匹配', unit: 'Ω / kΩ' },
    { symbolId: 'capacitor', name: '电容', meaning: '隔直通交、滤波、耦合', unit: 'pF / nF / μF' },
    { symbolId: 'inductor', name: '电感', meaning: '通直阻交、储能、谐振', unit: 'μH / mH' },
    { symbolId: 'vsource_ac', name: '交流源', meaning: '正弦测试信号输入源', unit: 'V / mV' },
    { symbolId: 'vccs', name: '压控电流源', meaning: 'MOS/FET 小信号模型 $g_m u_{gs}$', unit: 'S / mS' },
    { symbolId: 'cccs', name: '流控电流源', meaning: 'BJT 小信号模型 $\\beta i_b$', unit: 'A/A' },
    { symbolId: 'npn', name: 'NPN 三极管', meaning: '双极型电流放大器件', unit: '$\\beta, r_{be}$' },
    { symbolId: 'nmos', name: 'NMOS 管', meaning: '绝缘栅场效应放大/开关管', unit: '$g_m, r_{ds}$' },
    { symbolId: 'opamp', name: '运放', meaning: '理想差分高增益放大器', unit: 'V/V' },
    { symbolId: 'diode', name: '二极管', meaning: '单向导电、整流、钳位', unit: '$V_F$' }
  ],
  feedback: [
    { latex: 'A = \\frac{X_o}{X_{id}}', name: '开环增益', meaning: '基本放大电路无反馈时增益', unit: 'V/V' },
    { latex: 'F = \\frac{X_f}{X_o}', name: '反馈系数', meaning: '反馈网络引回比例', unit: '—' },
    { latex: 'AF', name: '环路增益', meaning: '决定稳定性与反馈深度', unit: '—' },
    { latex: '1 + AF', name: '反馈深度', meaning: '$|1+AF| \\gg 1$ 时满足深度负反馈', unit: '—' },
    { latex: 'A_f = \\frac{A}{1+AF}', name: '闭环增益', meaning: '引入负反馈后的整体增益', unit: 'V/V' },
    { latex: 'R_{if}, R_{of}', name: '闭环输入/输出电阻', meaning: '串联/电压使电阻按 $(1+AF)$ 变化', unit: 'Ω' }
  ],
  greek: [
    { latex: '\\alpha', name: 'Alpha', meaning: '共基极电流放大系数 / 衰减常数', unit: '—' },
    { latex: '\\beta', name: 'Beta', meaning: '共射极电流放大系数 / 反馈系数', unit: '—' },
    { latex: '\\gamma', name: 'Gamma', meaning: '体效应系数 / 传播常数', unit: '—' },
    { latex: '\\Delta', name: 'Delta', meaning: '增量、变化量（如 $\\Delta U_{BE}$）', unit: '—' },
    { latex: '\\theta / \\varphi', name: 'Theta / Phi', meaning: '相位角、相位裕度', unit: '° / rad' },
    { latex: '\\mu', name: 'Mu', meaning: '微（$10^{-6}$）或放大因数', unit: '—' },
    { latex: '\\omega', name: 'Omega (小写)', meaning: '角频率 $\\omega = 2\\pi f$', unit: 'rad/s' },
    { latex: '\\Omega', name: 'Omega (大写)', meaning: '电阻单位欧姆', unit: 'Ω' },
    { latex: '\\tau', name: 'Tau', meaning: 'RC/RL 时间常数', unit: 's / ms' },
    { latex: '\\varepsilon', name: 'Epsilon', meaning: '介电常数 / 误差极小值', unit: 'F/m' }
  ],
  math: [
    { latex: '\\parallel', name: '并联符', meaning: '$R_1 \\parallel R_2 = \\frac{R_1 R_2}{R_1 + R_2}$' },
    { latex: '\\approx', name: '约等于', meaning: '工程估算与忽略高阶小项' },
    { latex: '\\gg / \\ll', name: '远大于 / 远小于', meaning: '深度负反馈与高/低频近似前提' },
    { latex: '\\dot{U}, \\dot{I}', name: '相量符号', meaning: '正弦稳态复数幅值/有效值相量' },
    { latex: '\\frac{\\partial y}{\\partial x}', name: '偏导数', meaning: '多变量灵敏度与小信号线性化' },
    { latex: '\\left| H(j\\omega) \\right|', name: '幅频模值', meaning: '系统频率响应幅值增益' },
    { latex: '\\angle H(j\\omega)', name: '相频角', meaning: '系统输入输出相位差' },
    { latex: '\\sum / \\prod', name: '求和 / 连乘', meaning: '节点 KCL / 多级级联增益' }
  ],
  logic: [
    { symbolId: 'gate_and', name: '与 (AND)', meaning: '$Y = A \\cdot B$，全 1 出 1' },
    { symbolId: 'gate_or', name: '或 (OR)', meaning: '$Y = A + B$，有 1 出 1' },
    { symbolId: 'gate_not', name: '非 (NOT)', meaning: '$Y = \\overline{A}$，电平取反' },
    { symbolId: 'gate_nand', name: '与非 (NAND)', meaning: '$Y = \\overline{A \\cdot B}$，通用完备门' },
    { symbolId: 'gate_nor', name: '或非 (NOR)', meaning: '$Y = \\overline{A + B}$，通用完备门' },
    { symbolId: 'gate_xor', name: '异或 (XOR)', meaning: '$Y = A \\oplus B$，不同出 1' },
    { latex: '\\uparrow / \\downarrow', name: '时钟边沿', meaning: '上升沿 / 下降沿触发' },
    { latex: '\\text{X} / \\text{Z}', name: '无关 / 高阻态', meaning: '逻辑无关项 / 三态门断开' }
  ],
  units: [
    { symbol: 'Ω / kΩ / MΩ', name: '电阻 / 阻抗', meaning: '1 MΩ = $10^3$ kΩ = $10^6$ Ω', unit: 'V/A' },
    { symbol: 'F / μF / nF / pF', name: '电容', meaning: '1 μF = $10^3$ nF = $10^6$ pF', unit: 'C/V' },
    { symbol: 'H / mH / μH', name: '电感', meaning: '1 H = $10^3$ mH = $10^6$ μH', unit: 'Wb/A' },
    { symbol: 'Hz / kHz / MHz', name: '频率', meaning: '每秒周期数 $f = 1/T$', unit: 's⁻¹' },
    { symbol: 'dB', name: '分贝', meaning: '电压增益 $20\\lg|A_u|$，功率 $10\\lg|A_p|$', unit: '对数比' },
    { symbol: 'S / mS', name: '电导 / 跨导', meaning: '$g_m = \\Delta i_d / \\Delta u_{gs}$', unit: 'A/V' },
    { symbol: 'V / mV / μV', name: '电压', meaning: '电位差 / 峰峰值 $V_{pp}$', unit: 'J/C' },
    { symbol: 'A / mA / μA', name: '电流', meaning: '单位时间电荷量', unit: 'C/s' }
  ]
}
