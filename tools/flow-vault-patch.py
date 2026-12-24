# 乗り越えの技（2026-12-24、docs/FLOW_VAULT_2026-12-24.md）を index.html と canyon.html に当てる。何度当てても同じ。temple.html は make-page.cjs で作り直す。
import re
V = '20261224-gap-ease1'
CHANGED = ['foundation-runtime', 'i18n-en-extra', 'i18n', 'tip-usage', 'tips-demos', 'entry-flow', 'controls-guide', 'enhancements', 'practice-world', 'guided-intro', 'home-focus', 'skill-tree-core', 'skill-tree', 'human-view']
for path in ['index.html', 'canyon.html']:
    s = open(path, encoding='utf8').read(); before = s
    hook, mine = 'if(window.skyFallSave?.step?.(n))return;', 'if(window.skyFlowVault?.step?.(n))return;'
    if mine not in s:
        assert s.count(hook) == 1; s = s.replace(hook, hook + mine)
    s = re.sub(r'<script type="module" src="\./flow-vault\.js\?v=[^"]*"></script>', '', s); s = re.sub(r'<script type="module" src="\./gap-(?:auto|show)\.js\?v=[^"]*"></script>', '', s); s = re.sub(r'<script src="\./vault-switch\.js\?v=[^"]*"></script>', '', s)
    for name in CHANGED: s = re.sub(r'(\./' + re.escape(name) + r'\.js)\?v=[^"\']*', r'\1?v=' + V, s)
    tag = f'<script type="module" src="./human-view.js?v={V}"></script>'; assert s.count(tag) == 1, path
    s = s.replace(tag, f'<script type="module" src="./flow-vault.js?v={V}"></script><script type="module" src="./gap-auto.js?v={V}"></script><script type="module" src="./gap-show.js?v={V}"></script>' + tag)   # gap-auto.js：走るだけの跳び（docs/GAP_LEAP_2026-12-24.md）
    # スイッチは、それを読む物（一番早いのは skill-tree-core.js・entry-flow.js）より前
    first = min(m.start() for m in re.finditer(r'<script src="\./(?:entry-flow|skill-tree-core|tip-usage|controls-guide|tips-demos)\.js', s))
    s = s[:first] + f'<script src="./vault-switch.js?v={V}"></script>' + s[first:]
    open(path, 'w', encoding='utf8').write(s); print(path, 'changed' if s != before else 'same')
