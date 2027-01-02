// Touch devices: show plain slot words ("Chest", "Item 1") in loadout chips
// instead of keyboard-style slot letters ("C", "1"). Also loads the phone
// layout CSS. The loadout HTML is built in main.js with letter badges; this
// module swaps them after render so touch screens never show keycap labels.
import './mobile.css';

const SLOT_WORDS = {
  C: 'Chest', H: 'Head', G: 'Gloves',
  1: 'Item 1', 2: 'Item 2', 3: 'Item 3', 4: 'Item 4', 5: 'Item 5', 6: 'Item 6',
  L: 'Off-hand',
};

function rewriteSlots(root) {
  for (const el of root.querySelectorAll('.lo-chip .lo-slot')) {
    const word = SLOT_WORDS[el.textContent.trim()];
    if (!word) continue;
    el.classList.remove('lo-slot');
    el.classList.add('lo-slot-text');
    el.textContent = word;
  }
}

function hasChips(node) {
  return node.matches?.('.lo-chip') || !!node.querySelector?.('.lo-chip');
}

if (document.body) {
  new MutationObserver((records) => {
    if (!document.body.classList.contains('touch')) return;
    for (const rec of records) {
      for (const node of rec.addedNodes) {
        if (node.nodeType === 1 && hasChips(node)) rewriteSlots(node);
      }
    }
  }).observe(document.body, { childList: true, subtree: true });
}
