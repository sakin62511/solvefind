#!/usr/bin/env python3
"""P1-15 "Shareable collections" — patch applier for the LIVE solvefind website artifact.

Applies the exact P1-15 edits to a copy of the live index.html and verifies
each replacement hit exactly once. It does NOT touch the live artifact
itself: the parent applies the resulting diff through the artifact tools.

Base: the live copy at ~/workspace/ts-spaces/solvefind/index.html
(live v30, 27 Dec 2026: P0-4 Wilson votes live, P1-5 Just Landed, P1-6
comparison, P1-7 show-all, P1-9 platform filters; APP_ORIGIN still null —
the app is unpublished, so the website's collection UI ships in its honest
degraded form: an "Add to list" control that shows the offline line until
the app origin is recorded. No localStorage-only list is ever presented
as shareable — impl §7.)

Usage:
  python3 beat-taaft/p1-15-collections-live-patch.py [--check-only]
  # writes /tmp/solvefind-p1-15-patched.html + beat-taaft/p1-15-collections-live.patch
  #   + /tmp/solvefind-p1-15-script-2.js + /tmp/solvefind-p1-15-script-3.js
  #     (patched script blocks, for the sim test)
  # --check-only: verify the anchors still match the live file, apply nothing
"""
import difflib
import re
import sys

LIVE = '/home/hatch/workspace/ts-spaces/solvefind/index.html'
PATCHED = '/tmp/solvefind-p1-15-patched.html'
DIFF = '/home/hatch/workspace/solvefind/beat-taaft/p1-15-collections-live.patch'
SCRIPT2 = '/tmp/solvefind-p1-15-script-2.js'
SCRIPT3 = '/tmp/solvefind-p1-15-script-3.js'

EDITS = []

# 1. CSS: quiet .listbtn (same treatment as .savebtn) + flash line + My lists.
EDITS.append(('list CSS (.listbtn / .listflash / .mylists)', """
.savebtn{border:0;background:transparent;font-size:13px;font-weight:600;color:var(--muted);padding:8px 6px;min-height:44px;text-decoration:underline;text-underline-offset:3px}
.savebtn:hover{color:var(--ink)}""",
"""
.savebtn{border:0;background:transparent;font-size:13px;font-weight:600;color:var(--muted);padding:8px 6px;min-height:44px;text-decoration:underline;text-underline-offset:3px}
.savebtn:hover{color:var(--ink)}
/* P1-15 shareable collections — same quiet treatment as .savebtn. */
.listbtn{border:0;background:transparent;font-size:13px;font-weight:600;color:var(--muted);padding:8px 6px;min-height:44px;text-decoration:underline;text-underline-offset:3px}
.listbtn:hover{color:var(--ink)}
.listflash{font-size:13px;color:var(--muted);margin-top:6px;max-width:42ch}
.mylists{margin-top:28px;border-top:1px solid var(--hair);padding-top:20px}
.mylists h3{font-size:20px;font-weight:800;letter-spacing:-.02em}
.mylists p{margin-top:10px;font-size:15px}
.mylists .copybtn{min-height:36px;padding:6px 12px}"""))

# 1b. First-rank row: the quiet button needs the same pale colour as Save.
EDITS.append(('first-rank .listbtn colour', """.row.first .savebtn{color:rgba(245,241,232,.7)}""",
""".row.first .savebtn{color:rgba(245,241,232,.7)}
.row.first .listbtn{color:rgba(245,241,232,.7)}"""))

# 2. Transport helpers (script 2, after postServerVote): one generic
#    /actions caller + myCollections + the own-ids localStorage store.
#    All return null with no origin — the UI degrades, never invents.
EDITS.append(('collection transport helpers (script 2)', """body:JSON.stringify({action:'toggleVote',args:{toolId,browserToken}}),signal:ctrl.signal});}finally{clearTimeout(timer);}if(!res||!res.ok)return null;const j=await res.json();const d=j&&j.data?j.data:j;if(!d||typeof d.vote_count!=='number'||typeof d.voted!=='boolean')return null;return{voted:d.voted,vote_count:d.vote_count};}catch(e){return null;}}""",
"""body:JSON.stringify({action:'toggleVote',args:{toolId,browserToken}}),signal:ctrl.signal});}finally{clearTimeout(timer);}if(!res||!res.ok)return null;const j=await res.json();const d=j&&j.data?j.data:j;if(!d||typeof d.vote_count!=='number'||typeof d.voted!=='boolean')return null;return{voted:d.voted,vote_count:d.vote_count};}catch(e){return null;}}
/* P1-15 shareable collections — mode A transport (same /actions POST as
   P0-4 votes). The app is the system of record; the website has no
   server. APP_ORIGIN is still null (app unpublished) so every call
   returns null until the origin is recorded — the UI then degrades to
   the honest offline line, never to a localStorage-only list (a list
   that exists only in one browser is not a shareable list). */
const MY_LISTS_KEY='solvefind-my-collections-v1';
async function callAppAction(appOrigin,action,args){if(!appOrigin)return null;try{const ctrl=new AbortController();const timer=setTimeout(()=>ctrl.abort(),5000);let res;try{res=await fetch(String(appOrigin).replace(/\\/+$/,'')+'/actions',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action,args}),signal:ctrl.signal});}finally{clearTimeout(timer);}if(!res||!res.ok)return null;const j=await res.json();const d=j&&j.data?j.data:j;return d||null;}catch(e){return null;}}
async function fetchMyCollections(){const d=await callAppAction(APP_ORIGIN,'myCollections',{browserToken:getBrowserToken()});if(!d||!Array.isArray(d.collections))return null;return d.collections;}
function myListIds(){try{const v=JSON.parse(localStorage.getItem(MY_LISTS_KEY)||'[]');return Array.isArray(v)?v.filter(x=>typeof x==='string'):[];}catch(e){return[];}}
function rememberMyList(publicId){try{const ids=myListIds();if(!ids.includes(publicId)){ids.push(publicId);localStorage.setItem(MY_LISTS_KEY,JSON.stringify(ids));}}catch(e){}}"""))

# 3. listFlash vars (script 3, next to the vote flash vars).
EDITS.append(('listFlash vars', """let voteFlashUrl=null,voteFlashMsg='';""",
"""let voteFlashUrl=null,voteFlashMsg='';let listFlashUrl=null,listFlashMsg='';"""))

# 4. listFlash() (script 3, after voteFlash): same 4s pattern, but it
#    re-renders the view the visitor is actually on (Saved included).
EDITS.append(('listFlash()', """function voteFlash(url,msg){
  voteFlashUrl=url;voteFlashMsg=msg;
  runSearch(state.query||'Excel formula problem',{demo:state.demo});
  setTimeout(()=>{if(voteFlashUrl===url){voteFlashUrl=null;voteFlashMsg='';runSearch(state.query||'Excel formula problem',{demo:state.demo});}},4000);
}""",
"""function voteFlash(url,msg){
  voteFlashUrl=url;voteFlashMsg=msg;
  runSearch(state.query||'Excel formula problem',{demo:state.demo});
  setTimeout(()=>{if(voteFlashUrl===url){voteFlashUrl=null;voteFlashMsg='';runSearch(state.query||'Excel formula problem',{demo:state.demo});}},4000);
}
/* P1-15: same flash pattern as votes — a one-line message under the row
   that opened the chooser, cleared after 4s. Used for the offline line
   and chooser errors. Unlike voteFlash it re-renders the view the
   visitor is on, so a tap in the Saved view does not jump to results. */
function listFlash(url,msg){
  listFlashUrl=url;listFlashMsg=msg;
  if(state.savedView)renderSaved();else runSearch(state.query||'Excel formula problem',{demo:state.demo});
  setTimeout(()=>{if(listFlashUrl===url){listFlashUrl=null;listFlashMsg='';if(state.savedView)renderSaved();else runSearch(state.query||'Excel formula problem',{demo:state.demo});}},4000);
}"""))

# 5. Row "Add to list" button + flash line (rowHtml, next to Save).
EDITS.append(('rowHtml Add to list button', """    +'<button type="button" class="savebtn" data-save="'+esc(t.url)+'">'+(isSaved?'★ Saved':'☆ Save')+'</button>'
    +'</div></li>';""",
"""    +'<button type="button" class="savebtn" data-save="'+esc(t.url)+'">'+(isSaved?'★ Saved':'☆ Save')+'</button>'
    +'<button type="button" class="listbtn" data-list="'+esc(t.url)+'" data-list-name="'+esc(t.name)+'">＋ Add to list</button>'
    +(listFlashUrl===t.url?'<p class="listflash">'+esc(listFlashMsg)+'</p>':'')
    +'</div></li>';"""))

# 6. "More tools" rows: the same button + flash line (an unverified tool
#    can be listed too — the public page shows its real badge).
EDITS.append(('More-tools Add to list button', """        +'<div class="actions"><a class="visit" href="'+esc(t.url)+'" target="_blank" rel="noopener">Visit tool <span class="arr">&nearr;</span></a></div></li>').join('')+'</ol></section>';""",
"""        +'<div class="actions"><a class="visit" href="'+esc(t.url)+'" target="_blank" rel="noopener">Visit tool <span class="arr">&nearr;</span></a><button type="button" class="listbtn" data-list="'+esc(t.url)+'" data-list-name="'+esc(t.name)+'">＋ Add to list</button>'+(listFlashUrl===t.url?'<p class="listflash">'+esc(listFlashMsg)+'</p>':'')+'</div></li>').join('')+'</ol></section>';"""))

# 7. Modal: "Add to list" under the Visit link.
EDITS.append(('modal Add to list button', """    +'<p style="margin-top:18px"><a class="visit" href="'+esc(t.url)+'" target="_blank" rel="noopener">Visit tool <span class="arr">↗</span></a></p>';""",
"""    +'<p style="margin-top:18px"><a class="visit" href="'+esc(t.url)+'" target="_blank" rel="noopener">Visit tool <span class="arr">↗</span></a></p>'
    +'<p style="margin-top:12px"><button type="button" class="listbtn" data-list="'+esc(t.url)+'" data-list-name="'+esc(t.name)+'">＋ Add to list</button></p>';"""))

# 8. Chooser + My-lists render (script 3, after openModal, before the
#    modal close bindings). The chooser lives in the modal.
EDITS.append(('chooser + renderMyLists (script 3)', """$('#modalClose').addEventListener('click',()=>$('#modal').classList.remove('open'));""",
"""/* ---------- P1-15: shareable collections (chooser in the modal) ----------
   Entry: any [data-list] button (row, More-tools row, modal). With no
   app origin the honest offline line is all there is — no
   localStorage-only list is ever presented as shareable. With an origin
   the chooser opens in the modal: this browser's lists (myCollections +
   one getCollection per list for membership), + New list form, link +
   Copy link after create. */
const LIST_OFFLINE_MSG="Lists need the SolveFind app — try again when you're back online";
async function openListChooser(url,name,note){
  if(!APP_ORIGIN){
    listFlash(url,LIST_OFFLINE_MSG);
    const modal=$('#modal');
    if(modal&&modal.classList.contains('open')){
      const body=$('#modalBody');
      if(body&&body.innerHTML.indexOf('list-offline')===-1){
        body.innerHTML+='<p class="list-offline" style="margin-top:12px">'+esc(LIST_OFFLINE_MSG)+'</p>';
      }
    }
    return;
  }
  const modal=$('#modal'),body=$('#modalBody');
  body.innerHTML='<p class="eyebrow" style="color:var(--green-deep)">Shareable list</p><h2 id="modalTitle">Add '+esc(name)+' to a list</h2><p>Checking your lists…</p>';
  modal.classList.add('open');
  const lists=await fetchMyCollections();
  if(!lists){body.innerHTML='<p class="eyebrow" style="color:var(--green-deep)">Shareable list</p><h2 id="modalTitle">Add '+esc(name)+' to a list</h2><p>'+esc(LIST_OFFLINE_MSG)+'</p>';return;}
  let membership={};
  try{
    const res=await Promise.all(lists.map(l=>callAppAction(APP_ORIGIN,'getCollection',{publicId:l.publicId})));
    res.forEach((r,i)=>{const l=lists[i];if(r&&l)membership[l.publicId]=r.found&&Array.isArray(r.items)&&r.items.some(it=>it.url===url);});
  }catch(e){membership={};}
  const rows=lists.map(l=>{
    const inList=membership[l.publicId]===true;
    return '<li style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px;margin-top:10px"><span><b>'+esc(l.title)+'</b> <span style="color:var(--muted)">('+l.itemCount+')</span></span>'
      +(inList?'<span><b>In this list ✓</b> <button type="button" class="listbtn" data-list-remove="'+esc(l.publicId)+'" data-list-url="'+esc(url)+'">Remove</button></span>'
        :'<button type="button" class="copybtn" data-list-add="'+esc(l.publicId)+'" data-list-url="'+esc(url)+'" data-list-name="'+esc(name)+'">Add</button>')+'</li>';
  }).join('');
  body.innerHTML='<p class="eyebrow" style="color:var(--green-deep)">Shareable list</p>'
    +'<h2 id="modalTitle">Add '+esc(name)+' to a list</h2>'
    +'<p>Lists are yours, public by link, and never ranked. Saved in this browser — if you clear this browser’s data, you can’t edit this list again.</p>'
    +(lists.length?'<ul style="list-style:none;margin:0;padding:0">'+rows+'</ul>':'<p style="margin-top:12px">You haven’t made a list yet.</p>')
    +'<h4 style="margin-top:20px">New list</h4>'
    +'<p><input id="newListTitle" maxlength="80" placeholder="List name" style="width:100%;min-height:44px;border:1px solid var(--hair-strong);border-radius:4px;padding:10px 12px;font-size:15px" aria-label="List name"></p>'
    +'<p style="margin-top:8px"><input id="newListDesc" maxlength="200" placeholder="Description (optional)" style="width:100%;min-height:44px;border:1px solid var(--hair-strong);border-radius:4px;padding:10px 12px;font-size:15px" aria-label="Description (optional)"></p>'
    +'<p style="margin-top:10px"><button type="button" class="copybtn" data-list-create data-list-url="'+esc(url)+'" data-list-name="'+esc(name)+'">Create list</button></p>'
    +'<p id="listFormMsg" style="margin-top:10px">'+esc(note||'')+'</p>';
}
async function listAddTo(publicId,url,name){
  const d=await callAppAction(APP_ORIGIN,'addToCollection',{publicId,url,name,browserToken:getBrowserToken()});
  if(!d){const msg=$('#listFormMsg');if(msg)msg.textContent='That didn’t reach the app — try again.';return;}
  openListChooser(url,name,d.already?'Already in this list.':'Added to the list.');
}
async function listRemoveFrom(publicId,url){
  const d=await callAppAction(APP_ORIGIN,'removeFromCollection',{publicId,url,browserToken:getBrowserToken()});
  if(!d){const msg=$('#listFormMsg');if(msg)msg.textContent='That didn’t reach the app — try again.';return;}
  openListChooser(url,'','Removed from the list.');
}
async function listCreate(url,name){
  const msg=$('#listFormMsg');
  const titleEl=$('#newListTitle'),descEl=$('#newListDesc');
  const title=titleEl?titleEl.value.trim():'';
  if(!title){if(msg)msg.textContent='Give the list a name.';return;}
  const c=await callAppAction(APP_ORIGIN,'createCollection',{title,description:descEl&&descEl.value.trim()?descEl.value.trim():undefined,browserToken:getBrowserToken()});
  if(!c||!c.publicId){if(msg)msg.textContent='That didn’t reach the app — try again.';return;}
  rememberMyList(c.publicId);
  const added=await callAppAction(APP_ORIGIN,'addToCollection',{publicId:c.publicId,url,name,browserToken:getBrowserToken()});
  const link=String(APP_ORIGIN).replace(/\\/+$/,'')+'/#/c/'+c.publicId;
  if(msg)msg.innerHTML='List created'+(added?' — '+esc(name)+' is in it.':'')+' <a href="'+esc(link)+'" target="_blank" rel="noopener">'+esc(link)+'</a> <button type="button" class="copybtn" data-list-copy="'+esc(link)+'">Copy link</button>';
}
/* "My lists" section of the Saved view (impl §4/§7): renders only once
   the app endpoint is reachable. With no origin it shows nothing — no
   dead control, no localStorage-only list. */
async function renderMyLists(){
  const box=$('#myListsBox');if(!box)return;
  if(!APP_ORIGIN){box.innerHTML='';return;}
  const lists=await fetchMyCollections();
  if(!lists){box.innerHTML='<div class="mylists"><h3>My lists</h3><p>'+esc(LIST_OFFLINE_MSG)+'</p></div>';return;}
  if(!lists.length){box.innerHTML='<div class="mylists"><h3>My lists</h3><p>You haven’t made a list yet — add any tool to a list from its card.</p></div>';return;}
  box.innerHTML='<div class="mylists"><h3>My lists</h3>'+lists.map(l=>{
    const link=String(APP_ORIGIN).replace(/\\/+$/,'')+'/#/c/'+l.publicId;
    return '<p><a href="'+esc(link)+'" target="_blank" rel="noopener">'+esc(l.title)+'</a> · '+l.itemCount+' tool'+(l.itemCount===1?'':'s')+' <button type="button" class="copybtn" data-list-copy="'+esc(link)+'">Copy link</button></p>';
  }).join('')+'</div>';
}
$('#modalClose').addEventListener('click',()=>$('#modal').classList.remove('open'));"""))

# 9. Delegation: [data-list] + chooser controls (after the [data-save]
#    branch of the document click handler).
EDITS.append(('click delegation for lists', """  const s=e.target.closest('[data-save]');
  if(s){const url=s.getAttribute('data-save');if(saved.has(url))saved.delete(url);else saved.add(url);persistSaves();updateSavedCount();if(state.savedView)renderSaved();else runSearch(state.query||'Excel formula problem',{demo:state.demo});return;}""",
"""  const s=e.target.closest('[data-save]');
  if(s){const url=s.getAttribute('data-save');if(saved.has(url))saved.delete(url);else saved.add(url);persistSaves();updateSavedCount();if(state.savedView)renderSaved();else runSearch(state.query||'Excel formula problem',{demo:state.demo});return;}
  const li=e.target.closest('[data-list]');
  if(li){openListChooser(li.getAttribute('data-list'),li.getAttribute('data-list-name')||'');return;}
  const la=e.target.closest('[data-list-add]');
  if(la){listAddTo(la.getAttribute('data-list-add'),la.getAttribute('data-list-url'),la.getAttribute('data-list-name')||'');return;}
  const lr=e.target.closest('[data-list-remove]');
  if(lr){listRemoveFrom(lr.getAttribute('data-list-remove'),lr.getAttribute('data-list-url'));return;}
  const lc=e.target.closest('[data-list-create]');
  if(lc){listCreate(lc.getAttribute('data-list-url'),lc.getAttribute('data-list-name')||'');return;}
  const lcp=e.target.closest('[data-list-copy]');
  if(lcp){const link=lcp.getAttribute('data-list-copy');if(navigator.clipboard&&navigator.clipboard.writeText){navigator.clipboard.writeText(link).then(()=>{lcp.textContent='Copied ✓';}).catch(()=>{});}return;}"""))

# 10. Saved view: the My-lists box (rendered by renderMyLists only when
#     the endpoint is reachable).
EDITS.append(('Saved view My-lists box', """    :'<div class="empty"><h3>Nothing saved yet</h3><p>Tap ☆ Save on any tool in a Verified-5 and it waits here for you.</p></div>');
  const b=$('#backBtn');""",
"""    :'<div class="empty"><h3>Nothing saved yet</h3><p>Tap ☆ Save on any tool in a Verified-5 and it waits here for you.</p></div>')
    +'<div id="myListsBox"></div>';
  const b=$('#backBtn');"""))

# 11. Saved view: call renderMyLists after binding the back button.
EDITS.append(('Saved view renderMyLists() call', """  const b=$('#backBtn');if(b)b.addEventListener('click',()=>{state.savedView=false;$('#savedBtn').setAttribute('aria-pressed','false');runSearch(state.query||'Excel formula problem',{demo:state.demo});});
}""",
"""  const b=$('#backBtn');if(b)b.addEventListener('click',()=>{state.savedView=false;$('#savedBtn').setAttribute('aria-pressed','false');runSearch(state.query||'Excel formula problem',{demo:state.demo});});
  renderMyLists();
}"""))


def apply(text):
    for name, old, new in EDITS:
        n = text.count(old)
        if n != 1:
            raise SystemExit(f"ANCHOR FAIL [{name}]: found {n} (want exactly 1)")
        text = text.replace(old, new)
        print(f"ok [{name}]")
    return text


def main():
    check_only = '--check-only' in sys.argv
    live = open(LIVE, encoding='utf-8').read()
    patched = apply(live)
    if check_only:
        print(f"CHECK-ONLY: all {len(EDITS)} anchors hit exactly once in the live file. Nothing written.")
        return
    open(PATCHED, 'w', encoding='utf-8').write(patched)
    diff = ''.join(difflib.unified_diff(
        live.splitlines(keepends=True), patched.splitlines(keepends=True),
        fromfile='index.html (live, 2026-12-27)', tofile='index.html (P1-15 Shareable collections)'))
    open(DIFF, 'w', encoding='utf-8').write(diff)
    # Extract the two code script blocks (2 = helpers, 3 = app) for the sim test.
    blocks = re.findall(r'<script[^>]*>(.*?)</script>', patched, re.S)
    open(SCRIPT2, 'w', encoding='utf-8').write(blocks[2])
    open(SCRIPT3, 'w', encoding='utf-8').write(blocks[3])
    print(f"wrote {PATCHED}")
    print(f"wrote {DIFF} ({len(diff.splitlines())} diff lines)")
    print(f"wrote {SCRIPT2} + {SCRIPT3}")


if __name__ == '__main__':
    main()
