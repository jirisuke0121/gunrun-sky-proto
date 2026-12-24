# 横から見た図：ふつうのジャンプ・走るだけの跳び・ジャストの弧（数字はエンジンの定数どおり）。report.py から使う。
G, JV, RUN, CAP = 20.0, 7.2, 6.0, 7.5
def arc_points(x0, y0, vh, vy, T, n=40):
    return [(x0 + vh * T * i / n, y0 + vy * (T * i / n) - .5 * G * (T * i / n) ** 2) for i in range(n + 1)]
def low_arc(D, dy, v, vymin=3.0):
    Tn = (JV + (JV * JV - 2 * G * dy) ** .5) / G; Tlo = (vymin + (vymin * vymin - 2 * G * dy) ** .5) / G
    T = min(Tn, max(D / v, Tlo)); return T, (dy + .5 * G * T * T) / T, D / T
def arc_svg():
    S = 37; W, H = 380, 212; ox, oy = 104, 126                    # 踏み切りの縁が (ox, oy)。スマホの幅でそのまま読める大きさ
    X = lambda x: round(ox + x * S, 1); Y = lambda y: round(oy - y * S, 1)
    gap, depth = 1.8, 1.6; a, b = gap, gap + depth                # 着く屋根は 1.8〜3.4 m
    o = [f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}" role="img" aria-label="ふつうのジャンプは狭い屋根を跳び越える。着く所を決めると、同じ速さで屋根の上に着く。ジャストは手前から低く速く跳ぶ。">']
    o.append(f'<rect width="{W}" height="{H}" fill="#0c111d"/>')
    roof = lambda x0, x1: f'<rect x="{X(x0)}" y="{Y(0)}" width="{round((x1 - x0) * S, 1)}" height="{H - Y(0)}" fill="#55607c"/><rect x="{X(x0)}" y="{Y(0)}" width="{round((x1 - x0) * S, 1)}" height="3" fill="#9aa4bf"/>'
    o.append(roof(-3, 0)); o.append(roof(a, b)); o.append(roof(5.9, 8))
    path = lambda pts: 'M' + 'L'.join(f'{X(x)} {Y(y)}' for x, y in pts)
    # ふつうのジャンプ：6 m/s・7.2 m/s → 4.32 m 先。屋根を越えて次の隙間へ落ちる
    Tn = 2 * JV / G; pts = arc_points(0, 0, RUN, JV, Tn) + [(RUN * (Tn + t), -.5 * G * t * t - JV * t) for t in (.05, .1, .15, .2, .25)]
    o.append(f'<path d="{path(pts)}" fill="none" stroke="#e0718b" stroke-width="2" stroke-dasharray="6 4"/>')
    # 走るだけ：着く点（屋根の縁から 0.6 m 中）へ、走りの速さのまま
    D = a + .6; T, vy, vh = low_arc(D, 0, RUN); o.append(f'<path d="{path(arc_points(0, 0, vh, vy, T))}" fill="none" stroke="#35d39a" stroke-width="3"/>')
    # ジャスト：縁の 1.2 m 手前で押して、7.5 m/s
    Dj = 1.2 + D; Tj, vyj, vhj = low_arc(Dj, 0, CAP); o.append(f'<path d="{path(arc_points(-1.2, 0, vhj, vyj, Tj))}" fill="none" stroke="#ffd35a" stroke-width="3"/>')
    o.append(f'<circle cx="{X(D)}" cy="{Y(0)}" r="5" fill="#0c111d" stroke="#fff" stroke-width="2"/>')
    o.append(f'<circle cx="{X(-1.2)}" cy="{Y(0)}" r="4" fill="#ffd35a"/>')
    t = lambda x, y, s, fill='#ece7d9', anchor='start', size=13, w=400: f'<text x="{x}" y="{y}" font-size="{size}" font-weight="{w}" fill="{fill}" text-anchor="{anchor}">{s}</text>'
    o.append(t(X(2.2), Y(1.62), 'ふつうのジャンプ', '#f09bb0')); o.append(t(X(4.45), Y(.5), '跳び越えて', '#f09bb0', size=12)); o.append(t(X(4.45), Y(.5) + 15, '落ちる', '#f09bb0', size=12))
    o.append(t(X(.9), Y(-.62), '走るだけ', '#35d39a', 'middle', 13, 700))
    o.append(t(X(-2.7), Y(1.05), 'ジャスト', '#ffd35a', w=700)); o.append(t(X(-2.7), Y(1.05) + 16, '手前で押す', '#ffd35a', size=12))
    o.append(t(X(D), Y(-1.25), '着く所を', '#fff', 'middle', 12)); o.append(t(X(D), Y(-1.25) + 15, '先に決める', '#fff', 'middle', 12))
    o.append(f'<path d="M{X(D)} {Y(-.78)}V{Y(-.16)}" stroke="#fff" stroke-width="1.2"/>')
    o.append('</svg>')
    return ''.join(o), {'auto': (round(T, 2), round(vy, 1), round(vh, 1)), 'just': (round(Tj, 2), round(vyj, 1), round(vhj, 1)), 'normal': (round(Tn, 2), JV, RUN)}
if __name__ == '__main__':
    svg, info = arc_svg(); open('arcfig.svg', 'w').write(svg); print(info, len(svg))
