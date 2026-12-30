import type { ChatMessage, Conversation } from '@shared/types'

export interface DemoScenario {
  id: string
  category: string
  title: string
  prompt: string
  reasoning: string
  content: string
}

export const DEMO_SCENARIOS: DemoScenario[] = [
  {
    id: 'demo-flowchart',
    category: '流程图',
    title: '负反馈放大电路的设计流程',
    prompt: '请说明负反馈放大电路的设计流程',
    reasoning:
      '用户询问「设计流程」，属于典型的步骤与判断分支问题。按选形铁律应输出带菱形判断节点的 <Flowchart>，不添加无意义的滑杆。节点文案保持精简，确保自动布局清爽不拥挤。',
    content: `设计负反馈放大电路的核心思路是：**先定指标与组态，再按深度负反馈估算反馈网络，最后校验稳定性并实测修正**。

<Flowchart
  title="负反馈放大电路标准设计流程"
  direction="TB"
  nodes={[
    { id: "start", label: "明确设计指标（增益 / 带宽 / 阻抗）", type: "start" },
    { id: "topo", label: "选择反馈组态（电压/电流 + 串联/并联）", type: "process" },
    { id: "gain", label: "确定开环放大电路与基本增益 A", type: "process" },
    { id: "fb", label: "按深度负反馈估算反馈系数 F", type: "process" },
    { id: "checkGain", label: "闭环增益与带宽满足指标？", type: "decision" },
    { id: "phase", label: "相位裕度 ≥ 45°（无自激）？", type: "decision" },
    { id: "comp", label: "加入滞后/超前补偿网络", type: "process" },
    { id: "adjust", label: "调整 R_f 或前级增益 A", type: "process" },
    { id: "done", label: "电路定型并完成实测验证", type: "end" }
  ]}
  edges={[
    { from: "start", to: "topo" },
    { from: "topo", to: "gain" },
    { from: "gain", to: "fb" },
    { from: "fb", to: "checkGain" },
    { from: "checkGain", to: "phase", label: "是" },
    { from: "checkGain", to: "adjust", label: "否" },
    { from: "adjust", to: "fb" },
    { from: "phase", to: "done", label: "是" },
    { from: "phase", to: "comp", label: "否" },
    { from: "comp", to: "phase" }
  ]}
/>

### 关键判断准则
- **选组态**：要稳定输出电压选**电压反馈**，要稳定输出电流选**电流反馈**；需要高输入阻抗选**串联**，电流源驱动或虚地求和选**并联**。
- **防自激**：高频多级放大电路引入深度负反馈后易出现附加相移 $180^\\circ$，必须核验环路增益为 $0\\,\\text{dB}$ 时的相位裕度。`
  },
  {
    id: 'demo-compare-circuit',
    category: '双电路对比',
    title: '电压并联 vs 电流并联负反馈',
    prompt: '电压并联负反馈和电流并联负反馈区别',
    reasoning:
      '这是带参数对比的双电路拓扑题。应采用双栏 <HtmlView>（白底黑字可随滑杆联动标注阻值与闭环增益）+ <Slider> + <MetricGrid> + <DataTable>，直观呈现两者在采样方式、稳定目标和输入输出阻抗上的本质差异。',
    content: `{@state
Rf = 10
Rs_v = 1
R1 = 1
R2 = 10
}
{@computed
const Rmf = -Rf; // kΩ (Vout / Iin)
const Aif = -(1 + R2 / R1); // Iout / Iin
const r_in_trend = "均减小";
return { Rmf, Aif, r_in_trend };
}

两者**输入端均为并联（电流求和）**，因此输入电阻都大幅降低、适合电流信号输入；核心区别在**输出端的采样方式**：电压并联采输出电压（稳 $V_o$），电流并联采输出电流（稳 $I_o$）。

<Grid columns={2}>
  <Slider stateKey="Rf" label="电压并联反馈电阻 Rf" min={2} max={50} step={1} unit="kΩ" />
  <Slider stateKey="R2" label="电流并联取样支路 R2" min={2} max={30} step={1} unit="kΩ" />
</Grid>

<MetricGrid columns={3} items={[
  { label: "电压并联 互阻增益 Rmf", expr: "Rmf", unit: "kΩ", decimals: 1, note: "≈ -Rf（Vo / Ii）" },
  { label: "电流并联 电流增益 Aif", expr: "Aif", unit: "A/A", decimals: 1, note: "≈ -(1 + R2/R1)" },
  { label: "输入电阻变化", expr: "r_in_trend", unit: "", note: "并联负反馈共同特征" }
]} />

<Grid columns={2}>
  <HtmlView title="电压并联负反馈（Transimpedance）" height={255}>
    <div style="font-family:system-ui,-apple-system,sans-serif;background:#fff;color:#111827;padding:8px;">
      <svg viewBox="0 0 380 215" style="width:100%;height:auto;display:block;">
        <rect x="10" y="10" width="360" height="195" rx="10" fill="#fafafa" stroke="#e5e7eb" />
        <text x="26" y="34" font-size="12" fill="#6b7280" font-weight="600">输出端直接采样 Vo → 稳定输出电压</text>
        <line x1="28" y1="125" x2="115" y2="125" stroke="#111827" stroke-width="2" />
        <text x="30" y="116" font-size="11" fill="#111827">Ii</text>
        <circle cx="115" cy="125" r="3.5" fill="#111827" />
        <polygon points="145,95 145,155 215,125" fill="#ffffff" stroke="#111827" stroke-width="2" />
        <line x1="115" y1="125" x2="145" y2="125" stroke="#111827" stroke-width="2" />
        <text x="155" y="129" font-size="12" fill="#111827" font-weight="600">−A</text>
        <line x1="215" y1="125" x2="318" y2="125" stroke="#111827" stroke-width="2" />
        <circle cx="288" cy="125" r="3.5" fill="#111827" />
        <text x="322" y="129" font-size="12" fill="#111827" font-weight="600">Vo</text>
        <line x1="288" y1="125" x2="288" y2="178" stroke="#111827" stroke-width="1.6" />
        <rect x="278" y="142" width="20" height="24" fill="#fff" stroke="#111827" stroke-width="1.6" />
        <text x="305" y="158" font-size="11" fill="#6b7280">RL</text>
        <line x1="274" y1="178" x2="302" y2="178" stroke="#111827" stroke-width="2" />
        <line x1="280" y1="184" x2="296" y2="184" stroke="#111827" stroke-width="1.6" />
        <line x1="115" y1="125" x2="115" y2="66" stroke="#111827" stroke-width="1.8" />
        <line x1="115" y1="66" x2="165" y2="66" stroke="#111827" stroke-width="1.8" />
        <rect x="165" y="54" width="76" height="24" rx="4" fill="#ffffff" stroke="#111827" stroke-width="1.8" />
        <text id="rf-label" x="203" y="70" text-anchor="middle" font-size="11" font-weight="600" fill="#111827">Rf = 10 kΩ</text>
        <line x1="241" y1="66" x2="288" y2="66" stroke="#111827" stroke-width="1.8" />
        <line x1="288" y1="66" x2="288" y2="125" stroke="#111827" stroke-width="1.8" />
        <text id="rmf-badge" x="26" y="188" font-size="11" font-weight="600" fill="#111827">Rmf ≈ −10.0 kΩ  |  Ro ↓（近似电压源）</text>
      </svg>
    </div>
    <script>
      window.onStateUpdate(function(payload) {
        var rf = Number(payload.state.Rf || 10);
        var lbl = document.getElementById('rf-label');
        var badge = document.getElementById('rmf-badge');
        if (lbl) lbl.textContent = 'Rf = ' + rf + ' kΩ';
        if (badge) badge.textContent = 'Rmf ≈ −' + rf.toFixed(1) + ' kΩ  |  Ro ↓（近似电压源）';
      });
    </script>
  </HtmlView>

  <HtmlView title="电流并联负反馈（Current Amplifier）" height={255}>
    <div style="font-family:system-ui,-apple-system,sans-serif;background:#fff;color:#111827;padding:8px;">
      <svg viewBox="0 0 380 215" style="width:100%;height:auto;display:block;">
        <rect x="10" y="10" width="360" height="195" rx="10" fill="#fafafa" stroke="#e5e7eb" />
        <text x="26" y="34" font-size="12" fill="#6b7280" font-weight="600">输出支路串联取样 Io → 稳定输出电流</text>
        <line x1="28" y1="120" x2="108" y2="120" stroke="#111827" stroke-width="2" />
        <text x="30" y="111" font-size="11" fill="#111827">Ii</text>
        <circle cx="108" cy="120" r="3.5" fill="#111827" />
        <polygon points="136,90 136,150 202,120" fill="#ffffff" stroke="#111827" stroke-width="2" />
        <line x1="108" y1="120" x2="136" y2="120" stroke="#111827" stroke-width="2" />
        <text x="145" y="124" font-size="12" fill="#111827" font-weight="600">−A</text>
        <line x1="202" y1="120" x2="296" y2="120" stroke="#111827" stroke-width="2" />
        <rect x="284" y="128" width="24" height="22" fill="#fff" stroke="#111827" stroke-width="1.6" />
        <text x="314" y="143" font-size="11" fill="#6b7280">RL</text>
        <line x1="296" y1="120" x2="296" y2="128" stroke="#111827" stroke-width="1.8" />
        <line x1="296" y1="150" x2="296" y2="165" stroke="#111827" stroke-width="1.8" />
        <circle cx="296" cy="165" r="3.5" fill="#111827" />
        <text x="314" y="169" font-size="11" fill="#111827">Io →</text>
        <line x1="296" y1="165" x2="232" y2="165" stroke="#111827" stroke-width="1.6" />
        <rect x="190" y="154" width="42" height="22" rx="3" fill="#fff" stroke="#111827" stroke-width="1.6" />
        <text x="211" y="169" text-anchor="middle" font-size="10" fill="#111827">R1=1k</text>
        <line x1="190" y1="165" x2="108" y2="165" stroke="#111827" stroke-width="1.6" />
        <line x1="108" y1="165" x2="108" y2="120" stroke="#111827" stroke-width="1.6" />
        <line x1="258" y1="165" x2="258" y2="66" stroke="#111827" stroke-width="1.5" stroke-dasharray="4 3" />
        <rect x="176" y="54" width="76" height="24" rx="4" fill="#fff" stroke="#111827" stroke-width="1.8" />
        <text id="r2-label" x="214" y="70" text-anchor="middle" font-size="11" font-weight="600" fill="#111827">R2 = 10 kΩ</text>
        <line x1="176" y1="66" x2="108" y2="66" stroke="#111827" stroke-width="1.5" stroke-dasharray="4 3" />
        <line x1="108" y1="66" x2="108" y2="120" stroke="#111827" stroke-width="1.5" stroke-dasharray="4 3" />
        <text id="aif-badge" x="26" y="193" font-size="11" font-weight="600" fill="#111827">Aif ≈ −11.0 A/A  |  Ro ↑（近似电流源）</text>
      </svg>
    </div>
    <script>
      window.onStateUpdate(function(payload) {
        var r2 = Number(payload.state.R2 || 10);
        var lbl = document.getElementById('r2-label');
        var badge = document.getElementById('aif-badge');
        if (lbl) lbl.textContent = 'R2 = ' + r2 + ' kΩ';
        if (badge) badge.textContent = 'Aif ≈ −' + (1 + r2).toFixed(1) + ' A/A  |  Ro ↑（近似电流源）';
      });
    </script>
  </HtmlView>
</Grid>

<DataTable
  title="核心指标对比表"
  columns={["对比维度", "电压并联负反馈", "电流并联负反馈"]}
  rows={[
    ["输出采样对象", "输出电压 Vo（直接并联引回）", "输出电流 Io（经取样支路引回）"],
    ["输入求和方式", "并联（电流求和）", "并联（电流求和）"],
    ["输入电阻 Ri", "显著减小 (Ri / (1+AF))", "显著减小 (Ri / (1+AF))"],
    ["输出电阻 Ro", "显著减小（近似恒压源）", "显著增大（近似恒流源）"],
    ["稳定的目标增益", "互阻增益 Rmf = Vo / Ii", "电流增益 Aif = Io / Ii"],
    ["典型应用", "运放反相比例/I-V 跨阻放大", "LED 恒流驱动 / 电流放大级"]
  ]}
/>`
  },
  {
    id: 'demo-rc-lowpass',
    category: '波形与滑杆',
    title: 'RC 低通滤波为什么衰减高频',
    prompt: 'RC 低通滤波为什么衰减高频',
    reasoning:
      '这是典型的参数影响与频响曲线题。先声明 R、C_nF、f_test 状态，用 QuickJS 计算截止频率 fc、时间常数 tau、以及测试频率处的增益与相位，再给出滑杆、读数卡与对数坐标幅频响应曲线。',
    content: `{@state
R = 1000
C_nF = 100
f_test = 1000
}
{@computed
const C = C_nF * 1e-9;
const fc = 1 / (2 * Math.PI * R * C);
const tau_ms = R * C * 1000;
const xc = 1 / (2 * Math.PI * f_test * C);
const mag = 1 / Math.sqrt(1 + Math.pow(f_test / fc, 2));
const gain_db = 20 * Math.log10(mag);
const phase_deg = -Math.atan(f_test / fc) * (180 / Math.PI);
return { fc, tau_ms, xc, mag, gain_db, phase_deg };
}

**物理本质**：电容容抗为 $X_C = \\frac{1}{2\\pi f C}$。随着频率 $f$ 升高，$X_C$ 迅速变小，电容对交流信号越来越接近「短路」，于是与电阻 $R$ 分压时绝大部分压降落在 $R$ 上，输出电压 $V_{out}$ 被明显衰减。

$$|H(jf)| = \\frac{1}{\\sqrt{1 + (f / f_c)^2}}, \\qquad f_c = \\frac{1}{2\\pi RC}$$

<Grid columns={3}>
  <Slider stateKey="R" label="电阻 R" min={100} max={10000} step={100} unit="Ω" />
  <Slider stateKey="C_nF" label="电容 C" min={10} max={1000} step={10} unit="nF" />
  <Slider stateKey="f_test" label="观察频率 f" min={50} max={20000} step={50} unit="Hz" />
</Grid>

<MetricGrid columns={4} items={[
  { label: "截止频率 fc (-3 dB)", expr: "fc", unit: "Hz", decimals: 1 },
  { label: "当前容抗 Xc", expr: "xc", unit: "Ω", decimals: 1 },
  { label: "当前增益", expr: "gain_db", unit: "dB", decimals: 2 },
  { label: "相位滞后", expr: "phase_deg", unit: "°", decimals: 1 }
]} />

<WaveformChart
  title="一阶 RC 低通幅频响应（波特幅值图）"
  subtitle="拖动上方 R、C 滑杆可实时平移截止频率 fc，所有曲线在本地 QuickJS 沙箱计算（零 API 调用）"
  xLabel="频率 f (Hz)"
  yLabel="增益 |H(jf)| (dB)"
  xDomain={[20, 100000]}
  yDomain={[-42, 4]}
  xScale="log"
  series={[
    { label: "|H(jf)| 幅频曲线 (dB)", expr: "20 * Math.log10(1 / Math.sqrt(1 + Math.pow(x / fc, 2)))", color: "#111827" }
  ]}
  markers={[
    { label: "fc", xExpr: "fc", color: "#2563EB" },
    { label: "f", xExpr: "f_test", color: "#6B7280" }
  ]}
/>

<WaveformChart
  title="当前测试频率下的输入 / 输出正弦波形对比"
  xLabel="时间（归一化周期，0 ~ 2T）"
  yLabel="电压 (V)"
  xDomain={[0, 2]}
  yDomain={[-1.25, 1.25]}
  xScale="linear"
  series={[
    { label: "输入 Vin(t)", expr: "Math.sin(2 * Math.PI * x)", color: "#9CA3AF", dashed: true },
    { label: "输出 Vout(t)", expr: "mag * Math.sin(2 * Math.PI * x + phase_deg * Math.PI / 180)", color: "#111827" }
  ]}
/>

> **小提示**：你可以尝试将 $R$ 或 $C$ 拖大，观察截止频率左移后，直接在下方输入框追问「**按我现在滑杆的参数，10 kHz 时衰减多少 dB？**」，系统会自动携带当前 \`view_state\` 回答。`
  },
  {
    id: 'demo-concept',
    category: '纯文字公式',
    title: '深度负反馈条件的物理意义',
    prompt: '什么是深度负反馈条件？它在电路分析中有什么物理意义？',
    reasoning:
      '用户提问属于纯概念与推导问题，按选形铁律不硬凑滑杆、卡片或流程图，直接以精炼 Markdown + 独立块级公式讲解（推导 → 变形 → 简单例题）。',
    content: `### 一、核心结论

**深度负反馈条件**指的是负反馈放大电路满足：

$$|1 + A F| \\gg 1 \\quad (\\text{工程上通常取 } |AF| \\ge 10)$$

在此条件下，闭环增益近似为：

$$A_f \\approx \\frac{1}{F}$$

这意味着放大电路的增益**几乎完全取决于稳定、线性的反馈网络 $F$**，而不再受有源器件（晶体管/运放）参数离散性、温度漂移与老化的影响。

---

### 二、符号、成立条件与推导

设基本放大电路开环增益为 $A$，反馈网络反馈系数为 $F$，反馈深度为 $D = 1 + AF$。

1. 净输入量：$X_{id} = X_i - X_f = X_i - F X_o$
2. 输出量：$X_o = A X_{id} = A(X_i - F X_o)$
3. 移项解出闭环增益：

$$A_f = \\frac{X_o}{X_i} = \\frac{A}{1 + AF}$$

当 $|AF| \\gg 1$ 时，分母中的常数 $1$ 可相对 $AF$ 忽略，于是：

$$A_f = \\frac{A}{1 + AF} \\approx \\frac{A}{AF} = \\frac{1}{F}$$

---

### 三、常用变形与适用情形

| 表达式 | 适用情形 |
| --- | --- |
| $X_{id} = \\frac{X_i}{1+AF} \\approx 0$ | 运放「虚短 / 虚断」等效前提 |
| $X_i \\approx X_f = F X_o$ | 快速估算闭环电压/电流增益 |
| $\\frac{dA_f}{A_f} = \\frac{1}{1+AF} \\cdot \\frac{dA}{A}$ | 衡量闭环增益相对稳定性提升倍数 |

---

### 四、简单数值例题

设某电压串联负反馈放大器开环增益 $A = 10^4$，反馈系数 $F = 0.01$：
- 环路增益 $AF = 10^4 \\times 0.01 = 100 \\gg 1$，满足深度负反馈条件。
- 精确闭环增益：$A_f = \\frac{10^4}{1 + 100} \\approx 99.01$。
- 近似闭环增益：$A_f \\approx \\frac{1}{F} = 100$，相对误差仅约 $1\\%$。`
  }
]

export function createDemoConversation(scenario: DemoScenario): Conversation {
  const now = Date.now()
  const userMsg: ChatMessage = {
    id: `demo-u-${scenario.id}-${now}`,
    role: 'user',
    content: scenario.prompt,
    createdAt: now,
    isDemo: true
  }
  const assistantMsg: ChatMessage = {
    id: `demo-a-${scenario.id}-${now + 1}`,
    role: 'assistant',
    content: scenario.content,
    reasoningContent: scenario.reasoning,
    createdAt: now + 1,
    model: 'deepseek-flash',
    reasoningEffort: 'high',
    elapsedMs: 120,
    status: 'done',
    isDemo: true
  }
  return {
    id: `conv-demo-${scenario.id}-${now}`,
    title: `[演示] ${scenario.title}`,
    createdAt: now,
    updatedAt: now + 1,
    messages: [userMsg, assistantMsg],
    isDemo: true
  }
}
