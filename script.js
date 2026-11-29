let rawData = JSON.parse(document.getElementById('data').textContent);
let db = { rootId: "p1", homeId: "p1", people: {} };
let activePerson = null;
let previewBackupRootId = null;
let currentZoom = 1;

function genId() {
    return 'p' + Math.random().toString(36).substr(2, 7);
}

function initDb() {
    if (rawData.people && Object.keys(rawData.people).length > 0) {
        db = rawData;
        if (!db.rootId || !db.people[db.rootId]) {
            db.rootId = Object.keys(db.people).at(0);
        }
        if (!db.homeId || !db.people[db.homeId]) {
            db.homeId = db.rootId;
        }
    } else {
        let rootPerson = rawData.myGeneration ? rawData.myGeneration : rawData;
        function importOld(p, fId, mId) {
            if (!p || typeof p !== 'object') return null;
            let id = genId();
            let realF = p.f ? importOld(p.f, null, null) : (fId || null);
            let realM = p.m ? importOld(p.m, null, null) : (mId || null);
            db.people[id] = {
                id: id, n: p.n || "Ім'я", d: p.d || "Роки",
                g: p.g || "male", photos: p.photos || [],
                fId: realF, mId: realM, marriages: []
            };
            if (p.isRoot) { db.rootId = id; db.homeId = id; }
            if (p.sibs) p.sibs.forEach(s => importOld(s, realF, realM));
            if (p.ch) p.ch.forEach(c => importOld(c, p.g === 'female' ? null : id, p.g === 'female' ? id : null));
            if (p.marriages) {
                p.marriages.forEach(m => {
                    let spId = m.sp ? importOld(m.sp, null, null) : null;
                    db.people[id].marriages.push({ spId: spId });
                    if (spId && !db.people[spId].marriages.some(x => x.spId === id)) {
                        db.people[spId].marriages.push({ spId: id });
                    }
                    let father = p.g === 'female' ? spId : id;
                    let mother = p.g === 'female' ? id : spId;
                    if (m.ch) m.ch.forEach(c => importOld(c, father, mother));
                });
            }
            return id;
        }
        importOld(rootPerson, null, null);
    }
    const savedCenter = localStorage.getItem('tree_center_' + db.homeId);
    if (savedCenter && db.people[savedCenter]) {
        db.rootId = savedCenter;
    }
}

function getPerson(id) {
    return id ? db.people[id] : null;
}







function setAsRoot(id) {
    const person = getPerson(id);
    if (!person || id === db.rootId) return;
    if (!previewBackupRootId) previewBackupRootId = db.rootId;
    db.rootId = id;
    render();
    showPreviewBanner(person.n);
    setTimeout(focusMyFamily, 100);
}

function showPreviewBanner(name) {
    let banner = document.getElementById('previewBanner');
    if (!banner) {
        banner = document.createElement('div');
        banner.id = 'previewBanner';
        banner.style.cssText = 'position:sticky; top:68px; left:20px; z-index:99; background:#fef3c7; border:2px solid #f59e0b; padding:10px 18px; border-radius:10px; margin-bottom:20px; display:flex; gap:12px; align-items:center; box-shadow:0 4px 12px rgba(0,0,0,0.15);';
        document.body.insertBefore(banner, document.getElementById('treeWrapper'));
    }
    banner.style.display = 'flex';
    banner.innerHTML = `
        <span style="color:#92400e; font-weight:bold; font-size:13px;">👁️ Перегляд центру: <u>${name}</u></span>
        <button onclick="confirmNewCenter()" style="background:#4a7c59; color:#fff; border:none; padding:6px 12px; border-radius:6px; font-weight:bold; cursor:pointer;">✅ Запам'ятати центр</button>
        <button onclick="cancelPreviewCenter()" style="background:#fee2e2; color:#b91c1c; border:1px solid #f87171; padding:6px 12px; border-radius:6px; font-weight:bold; cursor:pointer;">↩️ Скасувати</button>
    `;
}

function hidePreviewBanner() {
    const banner = document.getElementById('previewBanner');
    if (banner) banner.style.display = 'none';
}

function confirmNewCenter() {
    previewBackupRootId = null;
    localStorage.setItem('tree_center_' + db.homeId, db.rootId);
    hidePreviewBanner();
    render();
}

function cancelPreviewCenter() {
    if (previewBackupRootId && db.people[previewBackupRootId]) {
        db.rootId = previewBackupRootId;
    }
    previewBackupRootId = null;
    hidePreviewBanner();
    render();
    setTimeout(focusMyFamily, 100);
}

function resetToHomeRoot() {
    if (db.homeId && db.people[db.homeId]) {
        db.rootId = db.homeId;
        previewBackupRootId = null;
        localStorage.removeItem('tree_center_' + db.homeId);
        hidePreviewBanner();
        render();
        setTimeout(focusMyFamily, 100);
    }
}

function getChildrenIds(p1Id, p2Id) {
    return Object.values(db.people).filter(p => {
        if (p1Id && p2Id) {
            return (p.fId === p1Id && p.mId === p2Id) || (p.fId === p2Id && p.mId === p1Id);
        }
        if (p1Id && !p2Id) {
            return (p.fId === p1Id && !p.mId) || (p.mId === p1Id && !p.fId);
        }
        return false;
    }).map(p => p.id);
}

function getAllChildrenIds(personId) {
    return Object.values(db.people)
        .filter(p => p.fId === personId || p.mId === personId)
        .map(p => p.id);
}

function getSiblingsIds(personId) {
    const p = getPerson(personId);
    if (!p || (!p.fId && !p.mId)) return [];
    return Object.values(db.people).filter(other => {
        if (other.id === personId) return false;
        const sameFather = p.fId && other.fId === p.fId;
        const sameMother = p.mId && other.mId === p.mId;
        return sameFather || sameMother;
    }).map(other => other.id);
}










function getAncestorTitle(gen, isSpouseSide, branch) {
    const suffix = isSpouseSide ? ' (Пара)' : '';
    const branchTxt = branch ? ` — ${branch}` : '';
    if (gen === 1) return (isSpouseSide ? 'Батьки (Пара)' : 'Мої батьки');
    if (gen === 2) return `Дідусь і Бабуся${branchTxt}${suffix}`;
    if (gen === 3) return `Прадідусь і Прабабуся${suffix}`;
    if (gen === 4) return `Прапрадідусь і Прапрабабуся${suffix}`;
    return `Пра(${gen - 2})дідусь і Бабуся${suffix}`;
}

function getAncestorSibTitle(gen, isSpouseSide) {
    const suffix = isSpouseSide ? ' (Пара)' : '';
    if (gen === 1) return `Дядько / Тітка${suffix}`;
    if (gen === 2) return `Двоюрідний дідусь / бабуся${suffix}`;
    return `Пра(${gen - 2})дядько / тітка${suffix}`;
}

function getDescendantTitle(gen, isDirectFromRoot) {
    const abs = Math.abs(gen);
    if (abs === 1) return isDirectFromRoot ? 'Дитина' : 'Племінник / Племінниця';
    if (abs === 2) return 'Онук / Онука';
    if (abs === 3) return 'Правнук / Правнучка';
    if (abs === 4) return 'Праправнук / Праправнучка';
    return `Пра(${abs - 2})нук / Пра(${abs - 2})нучка`;
}

function updateField(id, field, val) {
    const p = getPerson(id);
    if (p) p[field] = val;
}

function escAttr(str) {
    return String(str || '').replace(/"/g, '&quot;');
}

function cardHtml(id, allowSetRoot) {
    const p = getPerson(id);
    if (!p) return '';
    const sexClass = p.g === 'female' ? 'female' : 'male';
    const sexIcon = p.g === 'female' ? '👩' : '👨';
    const photos = (p.photos || []).slice(0, 3);
    const avatarsHtml = photos.length > 0
        ? photos.map(src => `<img src="${src}" class="avatar" onclick="viewFull('${src}')" title="Натисніть для збільшення">`).join('')
        : `<div style="font-size:26px; line-height:42px;">${sexIcon}</div>`;

    const rootBtn = (allowSetRoot && id !== db.rootId)
        ? `<button class="btn-mini house-tip" data-tip="Центрування по відношенню до цієї сім'ї" onclick="setAsRoot('${id}')">🏠</button>`
        : '';
    const delBtn = (id !== db.rootId)
        ? `<button class="btn-mini btn-del" onclick="deletePerson('${id}')" title="Видалити">×</button>`
        : '';

    return `<div class="card ${sexClass}" data-card-id="${id}">
        <div class="actions">
            <button class="btn-mini" onclick="toggleSex('${id}')" title="Змінити стать">${sexIcon}</button>
            <div>${rootBtn} ${delBtn}</div>
        </div>
        <div class="avatars-row">${avatarsHtml}</div>
        <input class="name" value="${escAttr(p.n)}" oninput="updateField('${id}', 'n', this.value)" placeholder="Ім'я та прізвище">
        <input class="dates" value="${escAttr(p.d)}" oninput="updateField('${id}', 'd', this.value)" placeholder="Роки життя">
        <button class="btn-photo" onclick="openAlbum('${id}')">📷 Фото (${(p.photos || []).length})</button>
    </div>`;
}








function buildFamilyUnit(personId, opts = {}) {
    const p = getPerson(personId);
    if (!p) return '';

    const marriages = p.marriages || [];
    const firstSpId = marriages.length > 0 ? marriages.at(0).spId : null;
    const spObj = getPerson(firstSpId);

    const boxClass = opts.isRootCenter ? 'family-box my-family' : 'family-box';
    const boxIdAttr = opts.isRootCenter ? 'id="my-family-box"' : '';
    const badgeClass = opts.isSpouseSide ? 'role-label-sp' : 'role-label';
    const labelHtml = opts.isRootCenter
        ? `<div class="my-family-label house-tip" data-tip="Центрування по відношенню до цієї сім'ї">🏡 Моя сім'я (Центр)</div>`
        : (opts.badgeText ? `<div class="${badgeClass}">${opts.badgeText}</div>` : '');

    const upBtn = (opts.allowUpBtn && !p.fId && !p.mId)
        ? `<button class="btn-up" onclick="addParents('${p.id}')">⬆️ + Батьки</button>`
        : '';

    const mainCol = `<div class="person-col">
        ${upBtn}
        ${cardHtml(p.id, !opts.isRootCenter)}
    </div>`;

    const spUpBtn = (spObj && !spObj.fId && !spObj.mId && opts.isRootCenter)
        ? `<button class="btn-up" onclick="addParents('${spObj.id}')">⬆️ + Батьки</button>`
        : '';

    const spCol = spObj ? `<div class="person-col">
        ${spUpBtn}
        ${cardHtml(spObj.id, true)}
    </div>` : '';

    const ring = spObj ? `<div class="ring">💍</div>` : '';

    const unitKey = spObj ? `unit_${p.id}_${spObj.id}` : `unit_${p.id}`;
    const altKey = spObj ? `unit_${spObj.id}_${p.id}` : '';
    const membersIds = spObj ? `${p.id},${spObj.id}` : `${p.id}`;
    const childOfAttr = opts.parentGroupKey ? `data-child-of="${opts.parentGroupKey}"` : '';
    const childOf2Attr = opts.parentGroupKey2 ? `data-child-of-2="${opts.parentGroupKey2}"` : '';

    const addChildBtn = `<button class="btn-add" onclick="addChild('${p.id}', '${spObj ? spObj.id : ''}')">+ Дитина</button>`;
    const addPairBtn = !spObj ? `<button class="btn-pair" onclick="addMarriage('${p.id}')">+ Пара</button>` : '';
    const sibBtn = opts.showSibBtn !== false
        ? `<button class="btn-sib" onclick="addSibling('${p.id}')">${opts.sibBtnText || '+ Брат/Сестра'}</button>`
        : '';
    const spSibBtn = (spObj && opts.isRootCenter)
        ? `<button class="btn-sib-sp" onclick="addSibling('${spObj.id}')">+ Брат/Сестра (Пара)</button>`
        : '';

    return `<div ${boxIdAttr} class="${boxClass}" data-unit-id="${unitKey}" data-alt-unit-id="${altKey}" data-members="${membersIds}" ${childOfAttr} ${childOf2Attr}>
        ${labelHtml}
        <div class="pair">
            ${mainCol}
            ${ring}
            ${spCol}
        </div>
        <div class="box-btns">
            ${addChildBtn}
            ${addPairBtn}
            ${sibBtn}
            ${spSibBtn}
        </div>
    </div>`;
}











function buildParentPairBox(fId, mId, titleText, isSpouseSide, childOfKey, childOfKey2) {
    const fObj = getPerson(fId);
    const mObj = getPerson(mId);
    if (!fObj && !mObj) return '';

    let badgeClass = isSpouseSide ? 'role-label-sp' : 'role-label';
    let fUpBtn = (fObj && !fObj.fId && !fObj.mId) ? `<button class="btn-up" onclick="addParents('${fObj.id}')">⬆️ + Батьки</button>` : '';
    let mUpBtn = (mObj && !mObj.fId && !mObj.mId) ? `<button class="btn-up" onclick="addParents('${mObj.id}')">⬆️ + Батьки</button>` : '';

    let fCol = fObj ? `<div class="person-col">
        ${fUpBtn}
        ${cardHtml(fObj.id, true)}
        <div class="box-btns"><button class="btn-sib" onclick="addSibling('${fObj.id}')">+ Брат/Сестра</button></div>
    </div>` : '';

    let mCol = mObj ? `<div class="person-col">
        ${mUpBtn}
        ${cardHtml(mObj.id, true)}
        <div class="box-btns"><button class="btn-sib" onclick="addSibling('${mObj.id}')">+ Брат/Сестра</button></div>
    </div>` : '';

    let ring = (fObj && mObj) ? `<div class="ring">💍</div>` : '';
    let unitKey = (fObj && mObj) ? `unit_${fObj.id}_${mObj.id}` : `unit_${fObj ? fObj.id : mObj.id}`;
    let altKey = (fObj && mObj) ? `unit_${mObj.id}_${fObj.id}` : '';
    let membersIds = [fObj ? fObj.id : '', mObj ? mObj.id : ''].filter(Boolean).join(',');
    let childOfAttr = childOfKey ? `data-child-of="${childOfKey}"` : '';
    let childOf2Attr = childOfKey2 ? `data-child-of-2="${childOfKey2}"` : '';

    let fChildOfAttr = (fObj && childOfKey) ? `data-f-child-of="${childOfKey}"` : '';
    let mChildOfAttr = (mObj && childOfKey2) ? `data-m-child-of="${childOfKey2}"` : '';

    let addKidBtnClass = isSpouseSide ? 'btn-sib-sp' : 'btn-add';
    let primaryParentId = fObj ? fObj.id : mObj.id;
    let secondParentId = (fObj && mObj) ? mObj.id : '';
    let addChildToParentsBtn = `<div class="box-btns" style="margin-top:8px;">
        <button class="${addKidBtnClass}" onclick="addChild('${primaryParentId}', '${secondParentId}')">+ Дитина (Брат/Сестра)</button>
    </div>`;

    return `<div class="family-box anc-box" data-unit-id="${unitKey}" data-alt-unit-id="${altKey}" data-members="${membersIds}" ${childOfAttr} ${childOf2Attr} ${fChildOfAttr} ${mChildOfAttr}>
        <div class="${badgeClass}">${titleText}</div>
        <div class="pair">
            ${fCol}
            ${ring}
            ${mCol}
        </div>
        ${addChildToParentsBtn}
    </div>`;
}








function buildGenerationsHtml() {
    const visited = new Set();
    const person = getPerson(db.rootId);
    if (!person) return '';

    visited.add(person.id);
    if (!person.marriages) person.marriages = [];

    let firstMarriage = person.marriages.length > 0 ? person.marriages.at(0) : null;
    let firstSpId = firstMarriage ? firstMarriage.spId : null;
    let firstSpObj = getPerson(firstSpId);
    if (firstSpId) visited.add(firstSpId);

    const rowsByGen = {};
    const genPeople = {};
    const ensureGen = (g) => {
        if (!rowsByGen[g]) rowsByGen[g] = { my: [], sp: [], all: [] };
        if (!genPeople[g]) genPeople[g] = [];
    };

    ensureGen(0);

    // 1. Будуємо центральний поверх (gen = 0)
    const myParentKey = (person.fId || person.mId)
        ? ((person.fId && person.mId) ? `unit_${person.fId}_${person.mId}` : `unit_${person.fId || person.mId}`)
        : '';
    const spParentKey = (firstSpObj && (firstSpObj.fId || firstSpObj.mId))
        ? ((firstSpObj.fId && firstSpObj.mId) ? `unit_${firstSpObj.fId}_${firstSpObj.mId}` : `unit_${firstSpObj.fId || firstSpObj.mId}`)
        : '';

    const mySibs = getSiblingsIds(person.id).filter(id => !visited.has(id));
    const mySibsHtml = mySibs.map(sibId => {
        visited.add(sibId);
        const sObj = getPerson(sibId);
        if (sObj && sObj.marriages) sObj.marriages.forEach(m => { if (m.spId) visited.add(m.spId); });
        return buildFamilyUnit(sibId, { badgeText: "Брат / Сестра (Я)", isSpouseSide: false, parentGroupKey: myParentKey });
    }).join('');

    const spSibs = firstSpId ? getSiblingsIds(firstSpId).filter(id => !visited.has(id)) : [];
    const spSibsHtml = spSibs.map(sibId => {
        visited.add(sibId);
        const sObj = getPerson(sibId);
        if (sObj && sObj.marriages) sObj.marriages.forEach(m => { if (m.spId) visited.add(m.spId); });
        return buildFamilyUnit(sibId, { badgeText: "Брат / Сестра (Пара)", isSpouseSide: true, parentGroupKey: spParentKey });
    }).join('');

    const centerFamilyHtml = buildFamilyUnit(person.id, {
        isRootCenter: true,
        allowUpBtn: true,
        showSibBtn: true,
        sibBtnText: '+ Брат/Сестра (Я)',
        parentGroupKey: myParentKey,
        parentGroupKey2: spParentKey
    });

    const mySideGroupHtml = mySibsHtml
        ? `<div class="sib-group">${mySibsHtml}${centerFamilyHtml}</div>`
        : centerFamilyHtml;

    const spSideGroupHtml = spSibsHtml
        ? `<div class="sib-group sib-group-sp">${spSibsHtml}</div>`
        : '';

    genPeople['0'].push(...mySibs, person.id, ...spSibs);







        // 2. Нескінченний підйом ВГОРУ по всіх поколіннях предків (gen = 1, 2, 3...)
    const upQueue = [];
    if (person.fId || person.mId) {
        upQueue.push({ fId: person.fId, mId: person.mId, gen: 1, side: 'my', branch: '' });
    }
    if (firstSpObj && (firstSpObj.fId || firstSpObj.mId)) {
        upQueue.push({ fId: firstSpObj.fId, mId: firstSpObj.mId, gen: 1, side: 'sp', branch: '' });
    }

    let maxGen = 0;

    function buildAncestorSiblings(sibIds, gpKey, gen, side) {
        return sibIds.map(auntId => {
            visited.add(auntId);
            const auntObj = getPerson(auntId);
            if (auntObj && auntObj.marriages) {
                auntObj.marriages.forEach(m => { if (m.spId) visited.add(m.spId); });
            }
            genPeople[gen].push({ id: auntId, side: side, fromAncestorSib: true });
            const unitHtml = buildFamilyUnit(auntId, {
                badgeText: getAncestorSibTitle(gen, side === 'sp'),
                isSpouseSide: side === 'sp',
                parentGroupKey: gpKey
            });
            return `<div class="rel-wrapper" data-rel-group="${auntId}" onmouseenter="highlightGroup('${auntId}', true)" onmouseleave="highlightGroup('${auntId}', false)">${unitHtml}</div>`;
        }).join('');
    }

    while (upQueue.length > 0 && maxGen < 30) {
        const item = upQueue.shift();
        let { fId, mId, gen, side, branch } = item;

        if (fId && visited.has(fId)) fId = null;
        if (mId && visited.has(mId)) mId = null;
        if (!fId && !mId) continue;

        if (fId) visited.add(fId);
        if (mId) visited.add(mId);

        ensureGen(gen);
        if (gen > maxGen) maxGen = gen;

        const fObj = getPerson(fId);
        const mObj = getPerson(mId);

        const fParentKey = (fObj && (fObj.fId || fObj.mId))
            ? ((fObj.fId && fObj.mId) ? `unit_${fObj.fId}_${fObj.mId}` : `unit_${fObj.fId || fObj.mId}`)
            : '';
        const mParentKey = (mObj && (mObj.fId || mObj.mId))
            ? ((mObj.fId && mObj.mId) ? `unit_${mObj.fId}_${mObj.mId}` : `unit_${mObj.fId || mObj.mId}`)
            : '';

        const fSibs = fId ? getSiblingsIds(fId).filter(id => !visited.has(id)) : [];
        const mSibs = mId ? getSiblingsIds(mId).filter(id => !visited.has(id)) : [];

        const fSibsHtml = buildAncestorSiblings(fSibs, fParentKey, gen, side);
        const mSibsHtml = buildAncestorSiblings(mSibs, mParentKey, gen, side);

        const titleText = getAncestorTitle(gen, side === 'sp', branch);
        const pairBoxHtml = buildParentPairBox(fId, mId, titleText, side === 'sp', fParentKey, mParentKey);

        rowsByGen[gen][side].push(`${fSibsHtml}${pairBoxHtml}${mSibsHtml}`);

        if (fObj && (fObj.fId || fObj.mId)) {
            upQueue.push({
                fId: fObj.fId,
                mId: fObj.mId,
                gen: gen + 1,
                side: side,
                branch: gen === 1 ? 'по батьку' : ''
            });
        }
        if (mObj && (mObj.fId || mObj.mId)) {
            upQueue.push({
                fId: mObj.fId,
                mId: mObj.mId,
                gen: gen + 1,
                side: side,
                branch: gen === 1 ? 'по матері' : ''
            });
        }
    }








        // 3. Нескінченний спуск ВНИЗ від найвищих предків до наймолодших нащадків
    const myCousinsHtmlList = [];
    const spCousinsHtmlList = [];
    let minGen = 0;

    for (let g = maxGen; g >= minGen && g > -30; g--) {
        const list = genPeople[g] || [];
        list.forEach(entry => {
            const parentId = typeof entry === 'string' ? entry : entry.id;
            const side = typeof entry === 'object' ? entry.side : 'my';
            const isFromAncestorSib = typeof entry === 'object' && entry.fromAncestorSib;

            const pObj = getPerson(parentId);
            if (!pObj) return;

            const marriagesList = (pObj.marriages && pObj.marriages.length > 0) ? pObj.marriages : [{ spId: null }];
            marriagesList.forEach((m, mIdx) => {
                const unitKey = m.spId ? `unit_${pObj.id}_${m.spId}` : `unit_${pObj.id}`;
                let kids = m.spId ? getChildrenIds(pObj.id, m.spId) : getAllChildrenIds(pObj.id);
                if (mIdx === 0 && m.spId) {
                    kids = [...kids, ...getChildrenIds(pObj.id, null)];
                }

                kids.filter(id => !visited.has(id)).forEach(kidId => {
                    visited.add(kidId);
                    const kidObj = getPerson(kidId);
                    if (kidObj && kidObj.marriages) {
                        kidObj.marriages.forEach(km => { if (km.spId) visited.add(km.spId); });
                    }

                    const nextG = g - 1;
                    ensureGen(nextG);
                    if (nextG < minGen) minGen = nextG;

                    genPeople[nextG].push(isFromAncestorSib ? { id: kidId, side: side, fromAncestorSib: true } : kidId);

                    if (nextG === 0) {
                        const cousinTitle = side === 'sp' ? 'Двоюрідні (Пара)' : 'Двоюрідний брат / сестра';
                        const unitHtml = buildFamilyUnit(kidId, {
                            badgeText: cousinTitle,
                            isSpouseSide: side === 'sp',
                            parentGroupKey: unitKey
                        });
                        const wrapped = `<div class="rel-wrapper" data-rel-group="${parentId}" onmouseenter="highlightGroup('${parentId}', true)" onmouseleave="highlightGroup('${parentId}', false)">${unitHtml}</div>`;
                        if (side === 'sp') spCousinsHtmlList.push(wrapped);
                        else myCousinsHtmlList.push(wrapped);
                    } else if (nextG > 0) {
                        const relTitle = getAncestorSibTitle(nextG, side === 'sp');
                        const unitHtml = buildFamilyUnit(kidId, {
                            badgeText: relTitle,
                            isSpouseSide: side === 'sp',
                            parentGroupKey: unitKey
                        });
                        rowsByGen[nextG][side].push(unitHtml);
                    } else {
                        const isDirect = (parentId === person.id) || (nextG <= -2 && !isFromAncestorSib);
                        const descTitle = getDescendantTitle(nextG, isDirect);
                        rowsByGen[nextG].all.push(buildFamilyUnit(kidId, {
                            badgeText: descTitle,
                            parentGroupKey: unitKey
                        }));
                    }
                });
            });
        });
    }

    // 4. Збираємо всі поверхи зверху вниз
    const rowsHtml = [];
    for (let g = maxGen; g >= minGen; g--) {
        if (g > 0) {
            const myHtml = rowsByGen[g].my.join('');
            const spHtml = rowsByGen[g].sp.join('');
            if (myHtml || spHtml) {
                rowsHtml.push(`<div class="gen-row">
                    ${myHtml ? `<div class="gen-group">${myHtml}</div>` : ''}
                    ${spHtml ? `<div class="gen-group">${spHtml}</div>` : ''}
                </div>`);
            }
        } else if (g === 0) {
            rowsHtml.push(`<div class="gen-row">
                ${myCousinsHtmlList.join('')}
                ${mySideGroupHtml}
                ${spSideGroupHtml}
                ${spCousinsHtmlList.join('')}
            </div>`);
        } else {
            const descHtml = rowsByGen[g].all.join('');
            if (descHtml) {
                rowsHtml.push(`<div class="gen-row">${descHtml}</div>`);
            }
        }
    }

    return rowsHtml.join('');
}










function findParentBox(wrapper, pKey) {
    let parentEl = wrapper.querySelector(`[data-unit-id="${pKey}"]`) || wrapper.querySelector(`[data-alt-unit-id="${pKey}"]`);
    if (parentEl) return parentEl;

    const ids = pKey.replace('unit_', '').split('_').filter(Boolean);
    const allBoxes = Array.from(wrapper.querySelectorAll('.family-box'));
    for (const personId of ids) {
        parentEl = allBoxes.find(box => {
            const members = (box.getAttribute('data-members') || '').split(',');
            return members.includes(personId);
        });
        if (parentEl) return parentEl;
    }
    return null;
}

function drawTreeLines() {
    const wrapper = document.getElementById('treeWrapper');
    const svg = document.getElementById('linesSvg');
    if (!wrapper || !svg) return;

    const wRect = wrapper.getBoundingClientRect();
    const zoom = currentZoom || 1;
    svg.setAttribute('width', wrapper.scrollWidth);
    svg.setAttribute('height', wrapper.scrollHeight);
    svg.innerHTML = '';

    const groups = {};
    wrapper.querySelectorAll('[data-child-of], [data-child-of-2]').forEach(childEl => {
        const keys = [childEl.getAttribute('data-child-of'), childEl.getAttribute('data-child-of-2')].filter(Boolean);
        keys.forEach(pKey => {
            const parentEl = findParentBox(wrapper, pKey);
            if (!parentEl) return;

            const realParentKey = parentEl.getAttribute('data-unit-id') || pKey;
            if (!groups[realParentKey]) {
                groups[realParentKey] = { parentEl: parentEl, children: [] };
            }
            if (!groups[realParentKey].children.includes(childEl)) {
                groups[realParentKey].children.push(childEl);
            }
        });
    });

    Object.values(groups).forEach((group, idx) => {
        const { parentEl, children } = group;
        const pRect = parentEl.getBoundingClientRect();
        const startX = (pRect.left - wRect.left + pRect.width / 2) / zoom;
        const startY = (pRect.bottom - wRect.top) / zoom;

        const childPoints = children.map(cEl => {
            const cRect = cEl.getBoundingClientRect();
            return {
                x: (cRect.left - wRect.left + cRect.width / 2) / zoom,
                y: (cRect.top - wRect.top) / zoom
            };
        });

        const minChildY = Math.min(...childPoints.map(pt => pt.y));
        const offset = ((idx % 5) - 2) * 5;
        const midY = startY + (minChildY - startY) * 0.5 + offset;

        const colors = ['#785137', '#3b6e4c', '#1e40af', '#9d174d', '#b45309'];
        const strokeColor = colors[idx % colors.length];
        const strokeWidth = '3';

        addSvgLine(svg, startX, startY, startX, midY, strokeColor, strokeWidth);

        const allX = [startX, ...childPoints.map(pt => pt.x)];
        addSvgLine(svg, Math.min(...allX), midY, Math.max(...allX), midY, strokeColor, strokeWidth);

        childPoints.forEach(pt => {
            addSvgLine(svg, pt.x, midY, pt.x, pt.y, strokeColor, strokeWidth);
        });
    });
}

function addSvgLine(svg, x1, y1, x2, y2, color, width) {
    const svgNs = 'http://' + 'www.w3.org/2000/svg';
    const line = document.createElementNS(svgNs, 'line');
    line.setAttribute('x1', x1);
    line.setAttribute('y1', y1);
    line.setAttribute('x2', x2);
    line.setAttribute('y2', y2);
    line.setAttribute('stroke', color);
    line.setAttribute('stroke-width', width);
    line.setAttribute('stroke-linecap', 'round');
    svg.appendChild(line);
}

function render() {
    const resetBtn = document.getElementById('homeResetBtn');
    if (resetBtn) {
        resetBtn.style.display = (db.rootId !== db.homeId && !previewBackupRootId) ? 'inline-block' : 'none';
    }

    const oldBox = document.getElementById('my-family-box');
    const oldLeft = oldBox ? oldBox.getBoundingClientRect().left : null;

    document.getElementById('tree').innerHTML = buildGenerationsHtml();

    const newBox = document.getElementById('my-family-box');
    if (newBox && oldLeft !== null) {
        const newLeft = newBox.getBoundingClientRect().left;
        window.scrollBy(newLeft - oldLeft, 0);
    }

    requestAnimationFrame(drawTreeLines);
}

window.addEventListener('resize', drawTreeLines);










function focusMyFamily() {
    const el = document.getElementById('my-family-box');
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'center' });
}

function highlightGroup(groupId, active) {
    document.querySelectorAll(`[data-rel-group="${groupId}"] .family-box`).forEach(box => {
        box.classList.toggle('highlight-rel', active);
    });
}

(function enableCardHoverHighlight() {
    const wrapper = document.getElementById('treeWrapper');
    if (!wrapper) return;

    function clearAllHighlights() {
        wrapper.querySelectorAll('.highlight-rel, .highlight-parent, .highlight-child').forEach(el => {
            el.classList.remove('highlight-rel', 'highlight-parent', 'highlight-child');
        });
    }

    wrapper.addEventListener('mouseover', (e) => {
        const card = e.target.closest('.card');
        if (!card) return;
        if (e.relatedTarget && card.contains(e.relatedTarget)) return;

        const box = card.closest('.family-box');
        if (!box) return;

        clearAllHighlights();
        card.classList.add('highlight-rel');

        const personId = card.getAttribute('data-card-id');
        const person = getPerson(personId);

        // 1. Батьки саме цієї людини (1 рівень вгору -> синій колір)
        let parentKeys = [];
        if (person && (person.fId || person.mId)) {
            if (person.fId && person.mId) parentKeys.push(`unit_${person.fId}_${person.mId}`);
            else parentKeys.push(`unit_${person.fId || person.mId}`);
        } else {
            const members = (box.getAttribute('data-members') || '').split(',');
            if (members.at(0) === personId && box.getAttribute('data-f-child-of')) {
                parentKeys.push(box.getAttribute('data-f-child-of'));
            } else if (members.at(1) === personId && box.getAttribute('data-m-child-of')) {
                parentKeys.push(box.getAttribute('data-m-child-of'));
            } else {
                const c1 = box.getAttribute('data-child-of');
                const c2 = box.getAttribute('data-child-of-2');
                if (c1) parentKeys.push(c1);
                if (c2 && members.length === 1) parentKeys.push(c2);
            }
        }

        parentKeys.forEach(pKey => {
            const parentBox = findParentBox(wrapper, pKey);
            if (parentBox && parentBox !== box) {
                parentBox.classList.add('highlight-parent');
            }
        });

        // 2. Діти цієї людини / її сім'ї (1 рівень вниз -> зелений колір)
        const unitId = box.getAttribute('data-unit-id');
        const altUnitId = box.getAttribute('data-alt-unit-id');
        const boxMembers = (box.getAttribute('data-members') || '').split(',').filter(Boolean);

        wrapper.querySelectorAll('.family-box').forEach(otherBox => {
            if (otherBox === box) return;
            const cKeys = [
                otherBox.getAttribute('data-child-of'),
                otherBox.getAttribute('data-child-of-2')
            ].filter(Boolean);

            const isChild = cKeys.some(k => {
                if (k === unitId || (altUnitId && k === altUnitId)) return true;
                const keyIds = k.replace('unit_', '').split('_').filter(Boolean);
                return keyIds.includes(personId) || keyIds.some(id => boxMembers.includes(id));
            });

            if (isChild) {
                otherBox.classList.add('highlight-child');
            }
        });
    });

    wrapper.addEventListener('mouseout', (e) => {
        const card = e.target.closest('.card');
        if (!card) return;
        if (e.relatedTarget && card.contains(e.relatedTarget)) return;
        clearAllHighlights();
    });
})();

(function enableDragScroll() {
    let isDown = false, startX, scrollLeft;
    window.addEventListener('mousedown', (e) => {
        if (['INPUT', 'BUTTON', 'IMG'].includes(e.target.tagName)) return;
        isDown = true;
        startX = e.pageX;
        scrollLeft = window.scrollX;
    });
    window.addEventListener('mouseup', () => { isDown = false; });
    window.addEventListener('mousemove', (e) => {
        if (!isDown) return;
        e.preventDefault();
        window.scrollTo(scrollLeft - (e.pageX - startX), window.scrollY);
    });
})();







function toggleSex(id) {
    const p = getPerson(id);
    if (p) { p.g = p.g === 'male' ? 'female' : 'male'; render(); }
}

function addParents(personId, skipRender = false) {
    const p = getPerson(personId);
    if (!p) return;
    if (!p.fId) {
        let fId = genId();
        db.people[fId] = { id: fId, n: "Батько", d: "Роки", g: "male", photos: [], fId: null, mId: null, marriages: [] };
        p.fId = fId;
    }
    if (!p.mId) {
        let mId = genId();
        db.people[mId] = { id: mId, n: "Мати", d: "Роки", g: "female", photos: [], fId: null, mId: null, marriages: [] };
        p.mId = mId;
    }
    const fObj = getPerson(p.fId);
    const mObj = getPerson(p.mId);
    if (fObj && mObj) {
        if (!fObj.marriages.some(m => m.spId === mObj.id)) fObj.marriages.push({ spId: mObj.id });
        if (!mObj.marriages.some(m => m.spId === fObj.id)) mObj.marriages.push({ spId: fObj.id });
    }
    if (!skipRender) render();
}

function addMarriage(personId) {
    const p = getPerson(personId);
    if (!p) return;
    let spId = genId();
    db.people[spId] = {
        id: spId, n: "Чоловік / Дружина", d: "Роки",
        g: p.g === 'male' ? 'female' : 'male',
        photos: [], fId: null, mId: null,
        marriages: [{ spId: personId }]
    };
    if (!p.marriages) p.marriages = [];
    p.marriages.push({ spId: spId });
    render();
}

function addChild(p1Id, p2Id) {
    const p1 = getPerson(p1Id);
    if (!p1) return;
    let fId = null, mId = null;
    if (p1.g === 'female') {
        mId = p1Id;
        fId = p2Id || null;
    } else {
        fId = p1Id;
        mId = p2Id || null;
    }
    let childId = genId();
    db.people[childId] = {
        id: childId, n: "Дитина", d: "Роки", g: "male",
        photos: [], fId: fId, mId: mId, marriages: []
    };
    render();
}

function addSibling(personId) {
    const p = getPerson(personId);
    if (!p) return;
    if (!p.fId && !p.mId) {
        addParents(personId, true);
    }
    let sibId = genId();
    db.people[sibId] = {
        id: sibId, n: "Брат / Сестра", d: "Роки", g: "male",
        photos: [], fId: p.fId, mId: p.mId, marriages: []
    };
    render();
}

function deletePerson(id) {
    if (id === db.rootId) return;
    Object.values(db.people).forEach(other => {
        if (other.fId === id) other.fId = null;
        if (other.mId === id) other.mId = null;
        if (other.marriages) {
            other.marriages = other.marriages.filter(m => m.spId !== id);
        }
    });
    delete db.people[id];
    render();
}








function openAlbum(id) {
    activePerson = getPerson(id);
    if (!activePerson) return;
    document.getElementById('albumTitle').textContent = `Фотоальбом: ${activePerson.n}`;
    renderGallery();
    document.getElementById('albumModal').style.display = 'flex';
}

function closeAlbum() { document.getElementById('albumModal').style.display = 'none'; activePerson = null; render(); }

function renderGallery() {
    document.getElementById('gallery').innerHTML = activePerson.photos.map((src, idx) => `
        <div class="photo-item">
            <img src="${src}" onclick="viewFull('${src}')">
            <button class="photo-del" onclick="delPhoto(${idx})">×</button>
        </div>
    `).join('');
}

function handleFiles(files) {
    Array.from(files).forEach(file => {
        const reader = new FileReader();
        reader.onload = e => {
            const img = new Image();
            img.onload = () => {
                const canvas = document.createElement('canvas');
                const max = 800;
                let w = img.width, h = img.height;
                if (w > max || h > max) { if (w > h) { h = Math.round(h * max / w); w = max; } else { w = Math.round(w * max / h); h = max; } }
                canvas.width = w; canvas.height = h;
                canvas.getContext('2d').drawImage(img, 0, 0, w, h);
                activePerson.photos.push(canvas.toDataURL('image/jpeg', 0.8));
                renderGallery();
            };
            img.src = e.target.result;
        };
        reader.readAsDataURL(file);
    });
    document.getElementById('fileInput').value = '';
}

function delPhoto(idx) { activePerson.photos.splice(idx, 1); renderGallery(); }
function viewFull(src) { document.getElementById('lightboxImg').src = src; document.getElementById('lightbox').style.display = 'flex'; }

function saveFile() {
    const cl = document.documentElement.cloneNode(true);
    cl.querySelector('#tree').innerHTML = '';
    const svg = cl.querySelector('#linesSvg');
    if (svg) svg.innerHTML = '';
    cl.querySelector('#gallery').innerHTML = '';
    cl.querySelector('#albumModal').style.display = 'none';
    cl.querySelector('#lightbox').style.display = 'none';
    const banner = cl.querySelector('#previewBanner');
    if (banner) banner.remove();
    cl.querySelector('#data').textContent = JSON.stringify(db);
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob(["<!DOCTYPE html>\n" + cl.outerHTML], {type: "text/html;charset=utf-8"}));
    a.download = "Rodove_Derevo.html";
    a.click();
}

function changeZoom(delta) {
    currentZoom = Math.min(1.5, Math.max(0.1, Math.round((currentZoom + delta) * 10) / 10));
    applyZoom();
}

function resetZoom() {
    currentZoom = 1;
    applyZoom();
}

function fitToScreen() {
    const w = document.getElementById('treeWrapper');
    w.style.transform = 'scale(1)';
    const treeWidth = w.scrollWidth;
    const screenWidth = window.innerWidth - 40;
    if (treeWidth > screenWidth) {
        currentZoom = Math.max(0.1, Math.floor((screenWidth / treeWidth) * 100) / 100);
    } else {
        currentZoom = 1;
    }
    applyZoom();
    window.scrollTo({ left: 0, behavior: 'smooth' });
}

function applyZoom() {
    const w = document.getElementById('treeWrapper');
    w.style.transform = `scale(${currentZoom})`;
    document.getElementById('zoomLabel').textContent = Math.round(currentZoom * 100) + '%';
    requestAnimationFrame(drawTreeLines);
}

initDb();
render();
