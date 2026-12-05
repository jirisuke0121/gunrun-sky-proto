#!/usr/bin/env python3
"""Apply the 2026-12-05 night-events changes to the event code that index.html, temple.html and canyon.html share.

The three pages carry the same minified event code (TM / Ga / Ca / cp / lp). This script makes the same edit in each,
checks that every pattern is found exactly once, and refuses to run twice. docs/NIGHT_EVENTS_2026-12-05.md.
    python3 tools/night-events-patch.py index.html temple.html canyon.html
"""
import re
import sys

MARK = 'function nightSurge(e,h)'
EDITS = [
    # Ordinary respawns: every tier with a script waits while an event is pending, on its way, or due within HOLD s
    # (before: only Hard waited, and only once the event had started).
    ('z.t<Oh&&!(window.skyChallenge.hardLike&&(ve.pending||ve.warn))&&',
     'z.t<Oh&&!(window.skyChallenge.profile()&&(ve.pending||ve.warn||window.skyNightEvents?.holding(z.t,eo,ve.i)))&&'),
    # A warning that has run out: a surge lands, the boss is sent, or the squeeze closes in (as before).
    ('if(ve.warn&&z.t>=ve.warn.at){let t=ve.warn,e=LM(t);ve.warn=null,ve.log.push({t:+z.t.toFixed(1),do:"squeeze",lead:e.lead,waited:+(t.at-mh-t.e.t).toFixed(1),...e.backOnly?{backOnly:!0}:{}})}',
     'if(ve.warn&&z.t>=ve.warn.at){let t=ve.warn;if(ve.warn=null,t.kind==="surge")nightSurge(t.e,t.f,!1)||(ve.pending={e:t.e,until:window.skyNightEvents.deadline(t.e),retry:.25,land:!0,h:t.f});else if(t.kind==="boss")window.skyBossZombie?.request(),ve.log.push({t:+z.t.toFixed(1),do:"boss",late:+(z.t-t.e.at).toFixed(1)});else{let e=LM(t);ve.log.push({t:+z.t.toFixed(1),do:"squeeze",lead:e.lead,waited:+(t.at-mh-t.e.t).toFixed(1),...t.e.at!=null?{late:+(z.t-t.e.at).toFixed(1)}:{},...e.backOnly?{backOnly:!0}:{}})}}'),
    # Pending events are retried every 0.25 s (was 0.5 s). A surge first looks for where it will come from and warns;
    # if there is no room when the warning runs out, it keeps trying to land until 3 s after its time (respawns stay held).
    # a squeeze culls only if it can then be placed (the culled bodies come back if not).
    ('if(ve.pending){let t=ve.pending;if(t.retry-=n,t.retry<=0){t.retry=.5,Ca(t.e.front+t.e.back);let e=cp(t.e.front,t.e.back);if(e)e.e=t.e,ve.pending=null;else if(z.t>t.until){Ca(t.e.front+t.e.back);let i=Ga(t.e.front+t.e.back,lo);ve.log.push({t:+z.t.toFixed(1),do:"squeeze\\u2192surge",ok:i,full:!i&&Qf()}),ve.pending=null}}}',
     'if(ve.pending){let t=ve.pending;if(t.retry-=n,t.retry<=0)if(t.retry=.25,t.e.do==="surge")if(t.land){let fin=z.t>t.until;(nightSurge(t.e,t.h,fin)||fin)&&(ve.pending=null)}else{let h=nightAnchor();h?(ve.warn={kind:"surge",e:t.e,f:h,b:h,at:Math.max(z.t+mh,t.e.at??0)},nightWarn(t.e),ve.pending=null):z.t>t.until&&(nightSurge(t.e,null),ve.pending=null)}else{let k=Ca(t.e.front+t.e.back),e=cp(t.e.front,t.e.back,t.e);if(e)e.e=t.e,ve.pending=null;else if(nightRestore(k),z.t>t.until){let k2=Ca(t.e.front+t.e.back),i=Ga(t.e.front+t.e.back,lo);i||nightRestore(k2),ve.log.push({t:+z.t.toFixed(1),do:"squeeze\\u2192surge",ok:i,full:!i&&Qf(),...t.e.at!=null?{late:+(z.t-t.e.at).toFixed(1)}:{}}),ve.pending=null}}}'),
    # The script: one event at a time (a later one waits while one is pending or on its way). Events with an arrival
    # time (night-events.js) are warned first; the free-tuning script (no `at`) runs as before.
    ('for(;ve.i<eo.length&&z.t>=eo[ve.i].t;){let t=eo[ve.i++];if(t.do==="surge"){Ca(t.n);let e=Ga(t.n,lo);e&&(ft.surges=(ft.surges||0)+1),ps("surge",{n:t.n,ok:!!e}),ve.log.push({t:+z.t.toFixed(1),do:"surge",n:t.n,ok:e,full:!e&&Qf()})}else if',
     'for(;!(ve.pending||ve.warn)&&ve.i<eo.length&&z.t>=eo[ve.i].t;){let t=eo[ve.i++];if(t.do==="surge")t.at==null||!window.skyNightEvents?nightSurge(t,null):ve.pending={e:t,until:window.skyNightEvents.deadline(t),retry:0};else if'),
    ('else if(t.do==="boss")window.skyBossZombie?.request();else t.do==="squeeze"&&(ve.pending={e:t,until:t.t+rp,retry:0})}',
     'else if(t.do==="boss")t.at==null||!window.skyNightEvents?window.skyBossZombie?.request():(ve.warn={kind:"boss",e:t,f:null,b:null,at:t.at},nightWarn(t));else t.do==="squeeze"&&(ve.pending={e:t,until:t.at!=null&&window.skyNightEvents?window.skyNightEvents.deadline(t):t.t+rp,retry:0})}'),
    # Culling to make room for an event: far (path cost over 15, was 35 on the tiers) and out of view, either behind a
    # wall from the player's head (as before) or off the screen. Returns the bodies so they can be put back.
    ('function Ca(n){let t=Sr()+n-(window.skyChallenge.cap(Math.min(U.maxZombies,99))+window.skyChallenge.extra(lo));if(t<=0)return 0;let e=c.pos.y+1.5,i=[];for(let s of Jt){if(s.dead||s.boss||s.stalker||s.guard||s.act)continue;let r=dn(s.pos.x,s.pos.y+.1,s.pos.z),a=r>=0?Vn[r]:1/0;a>35&&ys(s.pos.x,s.pos.y+1.6,s.pos.z,c.pos.x,e,c.pos.z)&&i.push({z:s,d:a})}i.sort((s,r)=>r.d-s.d);for(let s of i.slice(0,t))s.z.dead=!0,s.z.remove=!0;return Math.min(t,i.length)}',
     'function Ca(n){let t=Sr()+n-(window.skyChallenge.cap(Math.min(U.maxZombies,99))+window.skyChallenge.extra(lo));if(t<=0)return[];let e=c.pos.y+1.5,i=[],near=window.skyChallenge.profile()?15:35;Se.updateMatrixWorld();for(let s of Jt){if(s.dead||s.boss||s.stalker||s.guard||s.act)continue;let r=dn(s.pos.x,s.pos.y+.1,s.pos.z),a=r>=0?Vn[r]:1/0;if(!(a>near))continue;let hid=ys(s.pos.x,s.pos.y+1.6,s.pos.z,c.pos.x,e,c.pos.z),off=window.skyChallenge.profile()&&nightOffScreen(s);(hid||off)&&i.push({z:s,d:(hid&&(off||!window.skyChallenge.profile())?1e4:0)+(a>35?1e3:0)+Math.min(a,999)})}i.sort((s,r)=>r.d-s.d);let k=i.slice(0,t).map(s=>s.z);for(let s of k)s.dead=!0,s.remove=!0;return k}function nightRestore(k){if(k&&k.length)for(let s of k)s.dead=!1,s.remove=!1}function nightOffScreen(s){let v=new P(s.pos.x,s.pos.y+1,s.pos.z).project(Se);return!(v.z<1&&Math.abs(v.x)<1.1&&Math.abs(v.y)<1.1)}'),
    # Surges: candidate spots already pass the reach gate (spawn-reach.js), an anchor chosen at the warning is kept,
    # dogs are dressed as they spawn, and the count is returned.
    ('function Ga(n=5,t=5){if(window.skyZombieSearch?.suppressSpawns())return!1;let e=Math.hypot(c.vel.x,c.vel.z),i=e>1?c.vel.x/e:-Math.sin(c.yaw),s=e>1?c.vel.z/e:-Math.cos(c.yaw),r=c.pos.y+1.5,a=Math.min(n,window.skyChallenge.room(window.skyChallenge.cap(Math.min(U.maxZombies,99))+window.skyChallenge.extra(t)-Sr()));if(a<=0)return!1;n=a;let o=f=>lt.nodes.filter(u=>{let d=u.x-c.pos.x,p=u.z-c.pos.z,x=Math.hypot(d,p);return x>18&&x<38&&lt.out[u.id].length>=3&&Vn[u.id]<1/0&&(!f||(d*i+p*s)/x<-.2)}),l=o(!0);if(l.length||(l=o(!1)),!l.length)return!1;let h=null;for(let f=0;f<20&&!h;f++){let u=l[Math.random()*l.length|0];ys(u.x,u.y+1.6,u.z,c.pos.x,r,c.pos.z)&&(h=u)}h=h||l[Math.random()*l.length|0];let spawned=0;for(let f=0;f<n;f++){if(!window.skyChallenge.reserve())break;let point=null;for(let k=0;k<16;k++){let anchor=k?l[Math.random()*l.length|0]:h,u=(Math.random()-.5)*1.4,d=(Math.random()-.5)*1.4;bi(anchor.x+u,anchor.z+d,anchor.y,.3)||(u=d=0);let q={x:anchor.x+u,y:anchor.y+.01,z:anchor.z+d};if(window.skyChallenge.spawnAllowed(q,"surge")&&oe(q.x,q.y+.04,q.z,.32,1.8)){point=q;break}}if(!point)continue;let p=new ri(point.x,point.y,point.z);p.speedMul*=1.12,p.flank=!1,p.born="surge",p.spawnT=.3+f*.15,Jt.push(p),spawned++}if(!spawned)return!1;rn("\\u7FA4\\u308C\\u304C\\u6765\\u308B");for(let f=0;f<3;f++)setTimeout(()=>Tt.groan(.9,wn(h.x,h.z),!1),f*180);return!0}',
     'function nightSpots(h0){let e=Math.hypot(c.vel.x,c.vel.z),i=e>1?c.vel.x/e:-Math.sin(c.yaw),s=e>1?c.vel.z/e:-Math.cos(c.yaw),R=window.skyChallenge.profile()?window.skySpawnReach:null,o=f=>lt.nodes.filter(u=>{let d=u.x-c.pos.x,p=u.z-c.pos.z,x=Math.hypot(d,p);return x>18&&x<38&&lt.out[u.id].length>=3&&Vn[u.id]<1/0&&(!R||R.reachable(Vn[u.id],x))&&(!f||(d*i+p*s)/x<-.2)});if(h0){let near=lt.nodes.filter(u=>Math.hypot(u.x-h0.x,u.z-h0.z)<8&&Math.abs(u.y-h0.y)<3&&lt.out[u.id].length>=3&&Vn[u.id]<1/0&&(!R||R.reachable(Vn[u.id],Math.hypot(u.x-c.pos.x,u.z-c.pos.z))));if(near.length)return near}let l=o(!0);return l.length?l:o(!1)}function nightAnchor(){if(window.skyZombieSearch?.suppressSpawns())return null;let l=nightSpots();if(!l.length)return null;let r=c.pos.y+1.5;for(let f=0;f<20;f++){let u=l[Math.random()*l.length|0];if(ys(u.x,u.y+1.6,u.z,c.pos.x,r,c.pos.z))return u}return l[Math.random()*l.length|0]}function nightWarn(e){let a=J("alert");a&&(a.textContent=window.skyNightEvents?.banner(e)??"\\u26A0 \\u524D\\u3068\\u5F8C\\u308D\\u304B\\u3089\\u6765\\u308B"),Tt.alert()}function nightSurge(e,h,fin=!0){let k=Ca(e.n),d=e.dogs||0,label=window.skyNightEvents?.arrival(e),i=Ga(e.n,lo,h,d,label)||h&&Ga(e.n,lo,null,d,label);if(i||nightRestore(k),!i&&!fin)return i;i&&(ft.surges=(ft.surges||0)+1),ps("surge",{n:e.n,ok:!!i,...d?{dogs:d}:{}}),ve.log.push({t:+z.t.toFixed(1),do:"surge",n:e.n,ok:i,full:!i&&Qf(),...d?{dogs:d}:{},...e.at!=null?{late:+(z.t-e.at).toFixed(1)}:{}});return i}function Ga(n=5,t=5,h0=null,dogs=0,label="\\u7FA4\\u308C\\u304C\\u6765\\u308B"){if(window.skyZombieSearch?.suppressSpawns())return!1;let r=c.pos.y+1.5,a=Math.min(n,window.skyChallenge.room(window.skyChallenge.cap(Math.min(U.maxZombies,99))+window.skyChallenge.extra(t)-Sr()));if(a<=0)return!1;n=a;let l=nightSpots(h0);if(!l.length)return!1;let h=h0&&l.length?l[0]:null;for(let f=0;f<20&&!h;f++){let u=l[Math.random()*l.length|0];ys(u.x,u.y+1.6,u.z,c.pos.x,r,c.pos.z)&&(h=u)}h=h||l[Math.random()*l.length|0];let spawned=0;for(let f=0;f<n;f++){if(!window.skyChallenge.reserve())break;let point=null;for(let k=0;k<16;k++){let anchor=k<3?h:l[Math.random()*l.length|0],u=(Math.random()-.5)*1.4,d=(Math.random()-.5)*1.4;bi(anchor.x+u,anchor.z+d,anchor.y,.3)||(u=d=0);let q={x:anchor.x+u,y:anchor.y+.01,z:anchor.z+d};if(window.skyChallenge.spawnAllowed(q,"surge")&&oe(q.x,q.y+.04,q.z,.32,1.8)){point=q;break}}if(!point)continue;let p=new ri(point.x,point.y,point.z);p.speedMul*=1.12,p.flank=!1,p.born="surge",p.spawnT=.3+f*.15,spawned<dogs&&(p.dog=!0,window.skyZombieTypes?.dressDog?.(p)),Jt.push(p),spawned++}if(!spawned)return!1;label&&rn(label);for(let f=0;f<3;f++)setTimeout(()=>Tt.groan(.9,wn(h.x,h.z),!1),f*180);return spawned}'),
    # A squeeze may be placed while the player is in the air on the tiers (the last ground node, or where the jump is
    # heading, is used): about a third of play is airborne, which made squeezes wait.
    ('if(i<2||c.node<0||!c.onGround)return null;',
     'if(i<2||c.node<0||!c.onGround&&!window.skyChallenge.profile())return null;'),
    # The squeeze warning shows the stage's banner.
    ('function cp(n,t){let e=lp(n,t,mh);return e?(e.at=z.t+mh,ve.warn=e,Tt.alert(),',
     'function cp(n,t,ev){let e=lp(n,t,mh);return e?(e.at=z.t+mh,ve.warn=e,nightWarn(ev),'),
    # Direction pins: a surge has one origin, the boss none.
    ('if(e)for(let i of[t.f,t.b])n.push({b:Xa(i.x,i.z),s:1});',
     'if(e)for(let i of[t.f,t.b===t.f?null:t.b])i&&n.push({b:Xa(i.x,i.z),s:1});'),
    # Dogs shot down, and of those by the pistol (record stats; docs/NIGHT_EVENTS_2026-12-05.md checks the share).
    ('g&&(ft.gunKills=(ft.gunKills||0)+1),',
     'g&&(ft.gunKills=(ft.gunKills||0)+1),this.dog&&(ft.dogKills=(ft.dogKills||0)+1,g&&(ft.dogGunKills=(ft.dogGunKills||0)+1)),'),
    ('Object.assign(ft,{kills:0,gunKills:0,',
     'Object.assign(ft,{kills:0,gunKills:0,dogKills:0,dogGunKills:0,'),
]


# Page wiring: load night-events.js next to spawn-profile.js and refresh the cached scripts that changed.
VERSION = '20261205-night-v2'
WIRING = [
    (r'(<script src="\./spawn-profile\.js\?v=[^"]*"></script>\n)', r'\1<script src="./night-events.js?v=' + VERSION + '"></script>\n'),
    (r'\./challenge-difficulty\.js\?v=[^"]*"', './challenge-difficulty.js?v=' + VERSION + '"'),
    (r'\./enhancements\.js\?v=[^"]*"', './enhancements.js?v=' + VERSION + '"'),
    (r'\./i18n-en-extra\.js\?v=[^"]*"', './i18n-en-extra.js?v=' + VERSION + '"'),
    (r'\./i18n\.js\?v=[^"]*"', './i18n.js?v=' + VERSION + '"'),
]


def patch(path):
    text = open(path, encoding='utf-8').read()
    if MARK in text:
        print(f'{path}: already patched')
        return
    for old, new in EDITS:
        count = text.count(old)
        if count != 1:
            raise SystemExit(f'{path}: expected one match, found {count}: {old[:80]}')
        text = text.replace(old, new)
    for pattern, repl in WIRING:
        text, count = re.subn(pattern, repl, text)
        if count != 1:
            raise SystemExit(f'{path}: expected one match, found {count}: {pattern}')
    open(path, 'w', encoding='utf-8').write(text)
    print(f'{path}: {len(EDITS)} edits, {len(WIRING)} script tags')


if __name__ == '__main__':
    for p in sys.argv[1:]:
        patch(p)
