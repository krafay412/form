export const fields = [
  ['studentName', 'Student Name'],
  ['studentId', 'NU Student ID'],
  ['cnic', 'CNIC Number'],
  ['mobile', 'Student Mobile Number'],
  ['email', 'Email Address'],
  ['guardianMobile', 'Parent/Guardian Contact Number'],
];

export function normalizeTitle(value) {
  return value.normalize('NFKC').toLowerCase()
    .replace(/full\s*name/g, 'full name')
    .replace(/\brollno\b/g, 'roll no')
    .replace(/e[\s-]+mail/g, 'email')
    .replace(/[’']/g, '')
    .replace(/[^a-z0-9]+/g, ' ').replace(/\s+/g, ' ').trim();
}

// Match bounded words/phrases, not edit-distance guesses or arbitrary substrings.
// Exclusions keep personal, guardian, organization, and document labels apart.
export function classifyTitle(value) {
  const title = normalizeTitle(value);
  const guardian = /\b(?:parent|parents|guardian|guardians|father|fathers|mother|mothers|emergency)\b/.test(title);
  const phone = /\b(?:mobile|phone|telephone|contact|whatsapp)\b/.test(title);
  const name = /\bname\b/.test(title);
  const email = /\bemail\b/.test(title);
  const cnic = /\bcnic\b|\bnational (?:id|identity|identification)(?: card)? (?:number|no)\b/.test(title);
  const id = /\b(?:student|university|nu|registration) (?:student )?id\b|\b(?:roll|registration) (?:number|no)\b/.test(title);
  const uploadAction = /\b(?:upload|attach)\b/.test(title);
  if (uploadAction) return /\b(?:pdf|documents?|files?)\b/.test(title) ? 'upload' : null;
  if (/\b(?:undertaking|declaration)\b/.test(title) && !phone && !email && !name) return 'undertaking';
  if (guardian) return phone && !name && !email && !cnic && !id && !/\bstudent\b/.test(title) ? 'guardianMobile' : null;
  if (/\b(?:alternate|secondary|office|preferred|other|second)\b/.test(title)) return null;
  const candidates = [];
  if (name && !phone && !email && !id && !/\b(?:university|college|school|department|course|file|document|account|roommate|friend|spouse|sibling|brother|sister|teacher|faculty|leader|group|team|organization|company|institute)\b/.test(title) &&
    (!cnic || /\b(?:same as|as per|on|according to) cnic\b/.test(title))) candidates.push('studentName');
  if (id && !cnic && !name && !phone && !email) candidates.push('studentId');
  if (cnic && !name && !phone && !email && !id) candidates.push('cnic');
  if (phone && !name && !email && !cnic && !id) candidates.push('mobile');
  if (email && !name && !phone && !cnic && !id) candidates.push('email');
  return candidates.length === 1 ? candidates[0] : null;
}

export function canonicalKey(title) {
  return fields.find(([, label]) => label === title)?.[0] ||
    (title.startsWith('Undertaking:') ? 'undertaking' : title.startsWith('Upload the following documents') ? 'upload' : null);
}
