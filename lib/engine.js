function asString(value) { return typeof value === 'string' ? value : ''; }

function normalizeDocuments(input) {
  const raw = input?.documents ?? input?.docs ?? input?.records ?? input?.packet ?? [];
  const entries = Array.isArray(raw) ? raw : raw && typeof raw === 'object'
    ? Object.entries(raw).map(([id, value]) => typeof value === 'string' ? { id, text: value } : { ...value, id }) : [];
  return entries.map((item, index) => {
    if (typeof item === 'string') { const m=item.match(/^\s*([\w.-]+)\s*:\s*([\s\S]*)$/); const label=m?.[1]||'';const authorityLabel=/^(registrar|student|placement office|university|college|department)$/i.test(label); return { id: m&&!authorityLabel ? label : `D${index + 1}`, text: m&&!authorityLabel ? m[2] : item, title: '', type: '', source: '', date: '', metadata: {} }; }
    if (!item || typeof item !== 'object') return null;
    const metadata = Object.fromEntries(['status','kind','category','doc_type','docType','authority','type'].filter(k => item[k] != null).map(k => [k, asString(item[k])]));
    return {
      id: String(item.id ?? item.docId ?? item.documentId ?? item.name ?? `D${index + 1}`),
      text: asString(item.text ?? item.content ?? item.body ?? item.description),
      title: asString(item.title), type: asString(item.type), source: asString(item.source),
      date: asString(item.date ?? item.created_at ?? item.createdAt ?? item.effective_date ?? item.effectiveDate), metadata,
    };
  }).filter(Boolean);
}

function haystack(doc) { return `${doc.title} ${Object.values(doc.metadata || {}).join(' ')} ${doc.type} ${doc.source} ${doc.text}`.toLowerCase(); }
function compact(s) { return s.toLowerCase().replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim(); }
function classify(doc) {
  const text = compact(haystack(doc));
  const metadata = compact(Object.values(doc.metadata || {}).join(' '));
  const finalWording = /\b(?:final|approved|official)\s+(?:[a-z][\w.-]*\s+)?(?:policy|circular)\b|\bfinal_policy\b/;
  const policyContent = /\b(?:policy|circular|eligibility criteria|requires?|minimum|cutoff|threshold)\b/i.test(doc.text);
  const finalMetadata = /\b(?:final|approved|official|final policy|approved policy|official policy|final_policy|approved_policy|official_policy)\b/.test(metadata);
  if (finalWording.test(metadata) || finalWording.test(compact(`${doc.title} ${doc.text}`)) || (finalMetadata && policyContent)) return 'final policy';
  if (/\b(?:whatsapp|social media|forwarded message|rumou?r|friend|classmate)\s+(?:message|forward|post|says?|claims?|told me|from)\b|\b(?:my friend|a friend|classmate|email from a classmate)\s+(?:says?|claims?|told me|reports?)\b|\b(?:message|email)\s+from\s+(?:a\s+)?(?:classmate|friend)\b/.test(text)) return 'unofficial';
  if (/\b(draft|proposed|tentative)\b/.test(metadata) || /^(?:draft|proposed|tentative)\b/.test(compact(`${doc.title} ${doc.text}`))) return 'draft policy';
  const explicitPolicy = /\b(policy|circular|eligibility criteria)\b/.test(text);
  if (explicitPolicy && /\b(corrigendum|correction|supersedes|replaces earlier|revised|revision)\b/.test(text)) return 'final policy';
  if (/\b(official correction|student correction|record correction|official_correction)\b/.test(metadata)) return 'official correction';
  if (/\b(official correction|student correction|record correction|rectified|corrected|correction)\b/.test(metadata) || /\b(cgpa|gpa|backlogs?|arrears?|branch|department|batch|credits?|attendance|age)\b[^.;\n]{0,35}\b(rectified|corrected|correction)\b/.test(text)) return 'official correction';
  if (/\b(official record|student record|academic record|transcript|registrar|marksheet|grade sheet|official_record)\b/.test(text) || /\b(official record|student record|academic record|transcript|marksheet|grade sheet)\b/.test(metadata)) return 'official record';
  if (/\b(final|approved|official policy|final policy|policy)\b/.test(metadata) && /\b(cgpa|gpa|backlogs?|arrears?|branches|graduat|attendance|percentage|\d{2,3}%|age|credits?|minimum|cutoff|threshold)\b/.test(text)) return 'final policy';
  const policyWording = /\b(policy|eligibility|eligible candidates|requires?|minimum|cutoff|circular)\b/.test(text);
  if (policyWording && /\b(corrigendum|correction|supersedes|replaces earlier|revised|revision)\b/.test(text) && !/\b(student|record|transcript)\b/.test(text)) return 'final policy';
  if (/\b(final policy|approved policy|official policy|circular|final_policy)\b/.test(text) || (/\b(requires?|eligibility criteria|eligible candidates must)\b/.test(text) && /\b(cgpa|gpa|backlogs?|arrears?|branches|graduat|attendance|percentage|\d{2,3}%|age|credits?)\b/.test(text))) return 'final policy';
  return 'other';
}

function firstMatch(text, patterns) { for (const re of patterns) { const m = text.match(re); if (m) return m; } return null; }
function extractFacts(text) {
  const facts = {}; const put = (key, value) => { (facts[key] ||= []); if(!facts[key].includes(value))facts[key].push(value); }; let m;
  const factText=text.replace(/\([^)]*\)/g,' ');
  // A correction's endpoint belongs to its named field only.
  const correctionField = text.match(/\b(CGPA|GPA|attendance|backlogs?|arrears?|age|credits?|gap years?)\b[^.;\n]{0,55}\b(?:corrected|rectified|changed|updated)\b[^.;\n]{0,35}\bfrom\s+(\d+(?:\.\d+)?)\s*(?:%|percent)?\s+to\s+(\d+(?:\.\d+)?)/i);
  const correctionFieldKey = correctionField ? (/^(?:cgpa|gpa)$/i.test(correctionField[1]) ? 'cgpa' : /attendance/i.test(correctionField[1]) ? 'attendance' : /backlog|arrear/i.test(correctionField[1]) ? 'backlogs' : /age/i.test(correctionField[1]) ? 'age' : /credit/i.test(correctionField[1]) ? 'credits' : 'gap') : '';
  if (correctionField) {
    put(correctionFieldKey, Number(correctionField[3]));
  } else if (/\b(?:rectified|corrected|changed|updated)\b/i.test(text) && /\b(?:CGPA|GPA)\b/i.test(text) && (m = text.match(/\bfrom\s+\d+(?:\.\d+)?\s+to\s+(\d+(?:\.\d+)?)/i))) put('cgpa', Number(m[1]));
  else if ((m = factText.match(/\b(?:CGPA|GPA)\b[^\n.;]{0,60}?\b(?:is|of|:|=|rectified to|corrected to)?\s*(\d+(?:\.\d+)?)/i))) put('cgpa', Number(m[1]));
  const pct = '(\\d{1,3}(?:\\.\\d+)?)\\s*(?:%|percent)';
  const percentRules = [
    ['tenth', new RegExp(`(?:10th|class\\s*x\\b|class\\s*10|ssc|(?<!higher\\s)secondary)(?:[^\\n.;]{0,45}?)${pct}|${pct}[^\\n.;]{0,30}(?:10th|class\\s*x\\b|ssc)`, 'i')],
    ['twelfth', new RegExp(`(?:12th|class\\s*xii\\b|class\\s*12|hsc|higher\\s+secondary)(?:[^\\n.;]{0,45}?)${pct}|${pct}[^\\n.;]{0,30}(?:12th|class\\s*xii\\b|hsc)`, 'i')],
    ['aggregate', new RegExp(`(?:aggregate|overall)(?:[^\\n.;]{0,45}?)${pct}`, 'i')],
    ['board', new RegExp(`board(?:\\s+exam)?(?:[^\\n.;]{0,45}?)${pct}`, 'i')],
    ['attendance', new RegExp(`attendance(?:[^\\n.;]{0,35}?)${pct}`, 'i')],
  ];
  for (const [field,re] of percentRules) if (field!==correctionFieldKey && (m=text.match(re))) put(field, Number(m[1] || m[2]));
  if (correctionFieldKey==='backlogs') { /* The correction endpoint above is authoritative for this field. */ }
  else if (/\b(?:no (?:active )?backlogs?|zero (?:active )?backlogs?|backlog free|cleared all subjects|no arrears)\b/i.test(text)) put('backlogs', 0);
  else if ((m = firstMatch(text,[/\b(?:active\s+)?backlogs?\s*[:=]\s*(\d+)\b/i,/\b(\d+)\s+(?:active\s+)?(?:backlogs?|arrears?)\b/i]))) put('backlogs', Number(m[1]));
  if (/\b(?:backlog|arrear) history\b|\bcleared?\s+\d+\s+(?:backlogs?|arrears?)\b/i.test(text)) put('arrearsHistory', true);
  else if (/\bno history of (?:backlogs?|arrears?)\b/i.test(text)) put('arrearsHistory', false);
  if ((m=text.match(/\bbatch\s*[:#-]?\s*20\d{2}\s*[-–]\s*(20\d{2})\b/i))) put('year',Number(m[1]));
  else if ((m=firstMatch(text,[/\b(?:graduating in|batch of|class of|year of graduation|pass-outs? of|batch)\s*[:#-]?\s*(20\d{2})\b/i,/\b(20\d{2})\s+(?:pass-outs?|batch)\b/i]))) put('year',Number(m[1]));
  if ((m=text.match(/\b(B\.?Tech|M\.?Tech|MCA|BCA)\b/i))) put('degree',m[1].replaceAll('.','').toUpperCase());
  if ((m=text.match(/\b(?:gap years?|education gap)\b[^\n.;]{0,30}?(\d+)\b/i))) put('gap',Number(m[1]));
  if (correctionFieldKey!=='age' && (m=text.match(/\bage\s*(?:is|:|=)?\s*(\d{2})\b/i))) put('age',Number(m[1]));
  if (correctionFieldKey!=='credits' && (m=text.match(/\bcredits?\s*(?:earned)?\s*[:=]?\s*(\d+)\b/i))) put('credits',Number(m[1]));
  if ((m=text.match(/\bexperience\b[^\n.;]{0,30}?(\d+(?:\.\d+)?)\s*(?:years?|yrs?)|\b(\d+(?:\.\d+)?)\s*(?:years?|yrs?)\s+(?:of\s+)?(?:relevant\s+)?experience\b/i))) put('experience',Number(m[1]||m[2]));
  if ((m=firstMatch(text,[/\b(?:branch|department)\s*(?:is|:|of)?\s*(Computer Science|Information Technology|Electronics(?: and Communication)?|Electrical(?: Engineering)?|Mechanical(?: Engineering)?|Civil(?: Engineering)?|CSE|IT|ECE|EE|ME|CE)\b/i,/\b(?:degree in)\s*(Computer Science|Information Technology|Electronics|Electrical|Mechanical|Civil|CSE|IT|ECE|EE|ME|CE)\b/i]))) put('branch',normalizeBranch(m[1]));
  return facts;
}
function normalizeBranch(value) {
  const v=value.toLowerCase();
  if(v==='cse'||v.includes('computer'))return 'Computer Science'; if(v==='it'||v.includes('information'))return 'Information Technology';
  if(v==='ece'||v.includes('electronic'))return 'Electronics'; if(v==='ee'||v.includes('electrical'))return 'Electrical';
  if(v==='me'||v.includes('mechanical'))return 'Mechanical'; if(v==='ce'||v.includes('civil'))return 'Civil'; return value;
}
function extractCriteria(text,id) {
  const criteria=[]; const add=(field,op,value)=>criteria.push({field,op,value,policyId:id}); let m;
  const cgpaPatterns=[/\b(?:CGPA|GPA)\s*(?:of\s*)?(?:at least|minimum(?: of)?|>=|≥|cutoff(?: of)?|threshold(?: of)?)\s*(\d+(?:\.\d+)?)/i,/\bminimum\s+(\d+(?:\.\d+)?)\s+(?:CGPA|GPA)\b/i,/\b(\d+(?:\.\d+)?)\s*(?:or above|and above)\b[^.\n]{0,25}\b(?:CGPA|GPA)\b/i,/\b(\d+(?:\.\d+)?)\s+(?:CGPA|GPA)\s+and above\b/i,/\b(?:minimum|min)\s+(?:CGPA|GPA)\s+(?:revised\s+to\s+)?(\d+(?:\.\d+)?)/i,/\b(?:CGPA|GPA)\s+(?:cutoff|threshold)\s*(?:is|of|:)?\s*(\d+(?:\.\d+)?)/i];
  if((m=firstMatch(text,cgpaPatterns))) add('cgpa','min',Number(m[1]));
  else if((m=text.match(/\b(?:CGPA|GPA)\s*(?:of|>=|≥|:|is)?\s*(\d+(?:\.\d+)?)/i))) add('cgpa','min',Number(m[1]));
  const levels=[['tenth','(?:10th|class\\s*x\\b|class\\s*10|ssc|(?<!higher\\s)secondary)'],['twelfth','(?:12th|class\\s*xii\\b|class\\s*12|hsc|higher\\s+secondary)'],['aggregate','(?:aggregate|overall)'],['board','board(?:\\s+exam)?']];
  if((m=text.match(/(?:minimum|min(?:imum)? of|at least)\s*(\d{2,3}(?:\.\d+)?)\s*%?[^.\n]{0,20}\bthroughout (?:the )?academics\b/i))) for(const [f] of levels.slice(0,3)) add(f,'min',Number(m[1]));
  for(const [field,label] of levels){const re=new RegExp(`(?:${label})[^\\n.;]{0,45}?(?:at least|minimum(?: of)?|>=|≥)?\\s*(\\d{2,3}(?:\\.\\d+)?)\\s*(?:%|percent)|(?:at least|minimum(?: of)?|>=|≥)\\s*(\\d{2,3}(?:\\.\\d+)?)\\s*%[^\\n.;]{0,25}(?:${label})`,'i');if((m=text.match(re))&&!criteria.some(c=>c.field===field))add(field,'min',Number(m[1]||m[2]));}
  if((m=text.match(/\b(?:attendance|attendance percentage)\b[^\n.;]{0,35}?(?:at least|minimum(?: of)?|>=|≥)?\s*(\d{2,3}(?:\.\d+)?)\s*(?:%|percent)/i)))add('attendance','min',Number(m[1]));
  if(/\b(?:no|zero) (?:active )?backlogs?\b|\bmust have cleared all subjects\b/i.test(text))add('backlogs','max',0);
  else if((m=text.match(/\b(?:at most|maximum(?: of)?|no more than)\s*(\d+)\s+(?:active\s+)?(?:backlogs?|arrears?)\b/i)))add('backlogs','max',Number(m[1]));
  if(/\bno history of (?:backlogs?|arrears?)\b|\bwithout any (?:backlog|arrear) history\b/i.test(text))add('arrearsHistory','eq',false);
  if((m=text.match(/\b(?:open to|branches\s*:)\s*([^.;\n]+)/i))){
    const lead=m[1].split(/\bwith\s+(?:a\s+)?(?:CGPA|GPA|minimum|at least)\b/i)[0];
    const aliases=[['Computer Science','Computer Science'],['Information Technology','Information Technology'],['Electronics(?: and Communication)?','Electronics'],['Electrical(?: Engineering)?','Electrical'],['Mechanical(?: Engineering)?','Mechanical'],['Civil','Civil'],['CSE','Computer Science'],['ECE','Electronics'],['IT','Information Technology'],['EE','Electrical'],['ME','Mechanical'],['CE','Civil']];
    const names=[];for(const [label,value] of aliases)if(new RegExp(`\\b${label}\\b`,'i').test(lead)&&!names.includes(value))names.push(value);
    if(names.length)add('branch','in',names);
  }
  if((m=firstMatch(text,[/\b(?:graduating in|batch of|class of|pass-outs? of|eligible batch)\s*[:#-]?\s*(20\d{2})\b/i,/\b(20\d{2})\s+(?:pass-outs?|batch)\b/i])))add('year','eq',Number(m[1]));
  else if((m=text.match(/\bopen to\s+(20\d{2})\s+graduates?\b/i)))add('year','eq',Number(m[1]));
  if((m=text.match(/\b(?:required degree|degree required)\s*(?:is|:)?\s*(B\.?Tech|M\.?Tech|MCA|BCA)/i)))add('degree','eq',m[1].replaceAll('.','').toUpperCase());
  if((m=text.match(/\b(B\.?Tech|M\.?Tech|MCA|BCA)\b[^.\n]{0,35}\b(?:required|only|must)\b/i)))add('degree','eq',m[1].replaceAll('.','').toUpperCase());
  if((m=text.match(/\b(?:maximum|max|at most)\s+(?:age\s*)?(\d+)\b/i)))add('age','max',Number(m[1]));
  else if((m=text.match(/\bminimum\s+(\d+)\s+age\b|\bage\b[^\n.;]{0,25}?(?:at least|minimum|min)\s*(\d+)|\bage\s+(\d+)\b/i)))add('age','min',Number(m[1]||m[2]||m[3]));
  for(const [field,label] of [['gap','gap years?'],['credits','credits?']]){
    const re=new RegExp(`\\b(?:maximum|max|at most)\\s+(?:${field==='age'?'age\\s*':''})(\\d+)\\s+${label}|\\bminimum\\s+(\\d+)\\s+${label}|\\b${label}[^\\n.;]{0,25}?(?:at least|minimum|min|maximum|max|at most)?\\s*(\\d+)`,'i');
    if((m=text.match(re))){const val=Number(m[1]||m[2]||m[3]);const isMax=!!m[1]||/\b(?:maximum|max|at most)\b/i.test(m[0]);add(field,isMax?'max':'min',val);}
  }
  if((m=text.match(/\b(?:minimum|min(?:imum)? of|at least)\s+(\d+(?:\.\d+)?)\s*(?:years?|yrs?)\s+(?:of\s+)?(?:relevant\s+)?experience\b|\bexperience\s+(?:of\s+)?(?:at least|minimum|min)\s+(\d+(?:\.\d+)?)\s*(?:years?|yrs?)\b/i)))add('experience','min',Number(m[1]||m[2]));
  return criteria;
}
function hasUnparsedRequirement(text,criteria){
  const fields=new Set(criteria.map(c=>c.field));
  if(/\b(?:CGPA|GPA)\b/i.test(text)&&/\b(?:minimum|min|at least|cutoff|threshold|\d+(?:\.\d+)?\s*(?:or above|and above))\b/i.test(text)&&!fields.has('cgpa'))return true;
  if(/\b(?:no|zero)\s+(?:active\s+)?backlogs?\b|\bno history of (?:backlogs?|arrears?)\b/i.test(text)&&!fields.has('backlogs')&&!fields.has('arrearsHistory'))return true;
  if(/\b(?:attendance|10th|12th|class\s*x|class\s*xii|ssc|hsc|secondary|aggregate|overall|board)\b[^\n.;]{0,50}\b\d{2,3}\s*%/i.test(text)&&!['attendance','tenth','twelfth','aggregate','board'].some(f=>fields.has(f)))return true;
  if(/\b(?:minimum|min|at least|at most|maximum|max|cutoff|threshold|must|required|throughout|open to|eligible batch)\b/i.test(text)&&criteria.length===0)return true;
  const clauses=text.split(/\b(?:and|but|also)\b|[;.!?]/i).map(s=>s.trim()).filter(Boolean);
  for(const clause of clauses){
    if(!/\b(?:minimum|min|at least|at most|maximum|max|cutoff|threshold|must|required|throughout|open to|eligible batch)\b/i.test(clause))continue;
    if(/\bexperience\b/i.test(clause)&&!fields.has('experience'))return true;
    if(/\b\d+\s*(?:years?|yrs?)\b/i.test(clause)&&!fields.has('experience')&&!fields.has('gap'))return true;
    const supported=[['cgpa',/\b(?:cgpa|gpa)\b/i],['backlogs',/\bbacklogs?\b/i],['arrearsHistory',/\b(?:arrears?|backlog) history\b/i],['attendance',/\battendance\b/i],['tenth',/\b(?:10th|class\s*x\b|ssc|(?<!higher\s)secondary)\b/i],['twelfth',/\b(?:12th|class\s*xii\b|hsc|higher secondary)\b/i],['aggregate',/\b(?:aggregate|overall)\b/i],['board',/\bboard\b/i],['branch',/\bbranches\s*:/i],['year',/\b(?:batch|graduates?|pass-outs?|graduating)\b/i],['age',/\bage\b/i],['gap',/\bgap years?\b/i],['credits',/\bcredits?\b/i],['degree',/\b(?:degree|B\.?Tech|M\.?Tech|MCA|BCA)\b/i]];
    for(const [field,re] of supported)if(re.test(clause)&&!fields.has(field))return true;
  }
  return false;
}
function compare(value,c){if(c.value===null)return value>=0;return c.op==='min'?value>=c.value:c.op==='max'?value<=c.value:c.op==='eq'?value===c.value:c.op==='in'?c.value.includes(value):false;}
function dateValue(doc){const m=doc.date.match(/(20\d{2})[-/.]?(\d{2})?[-/.]?(\d{2})?/);return m?Number(m[1]+(m[2]||'00')+(m[3]||'00')):0;}
function policyCompany(doc){const text=`${doc.title} ${doc.text}`;const m=text.match(/\b(?:policy\s+for|for|at)\s+(?:the\s+)?([A-Z][A-Za-z0-9&.-]+)\b/)||text.match(/\b(?:approved|final|official)\s+([A-Z][A-Za-z0-9&.-]+)\s+policy\b/);return m?.[1]?.toLowerCase()||'';}
function decide(input){
  const docs=normalizeDocuments(input);if(!docs.length)return{decision:'insufficient_info',evidence:['D1'],trace:['No documents were supplied.']};
  const tagged=docs.map(doc=>({...doc,authority:classify(doc)}));const byId=new Map(tagged.map(d=>[d.id,d]));const known=new Set(byId.keys());const superseded=new Set();
  for(const d of tagged){if(!['final policy','official correction'].includes(d.authority))continue;const targets=[];for(const m of d.text.matchAll(/\b(?:supersedes|replaces)\s+(?:document\s+)?([\w-]+(?:\.[\w-]+)*)/ig))targets.push(m[1]);for(const m of d.text.matchAll(/\b([\w-]+(?:\.[\w-]+)*)\s+is\s+(?:withdrawn|cancelled)\b/ig))targets.push(m[1]);for(const id of targets){const target=byId.get(id);if(!target)continue;if(target.authority==='final policy'&&d.authority!=='final policy')continue;if(['official record','official correction'].includes(target.authority)&&!['final policy','official correction'].includes(d.authority))continue;superseded.add(id);}}
  const question=asString(input?.question??input?.query);const company=question.match(/\b(?:for|at|with|apply to|apply for|to)\s+(?:the\s+)?([A-Z][A-Za-z0-9&.-]+)\b/);
  let policies=tagged.filter(d=>d.authority==='final policy'&&!superseded.has(d.id));
  if(company){const match=policies.filter(p=>haystack(p).includes(company[1].toLowerCase()));const neutral=policies.filter(p=>{if(!/\b(?:corrigendum|policy correction|revised policy)\b/i.test(p.text)||! /\bpolicy\b/i.test(p.text))return false;const named=policyCompany(p);return !named||named===company[1].toLowerCase();});const unscoped=policies.filter(p=>!policyCompany(p)&&!neutral.includes(p));policies=[...new Set([...match,...unscoped,...((match.length||unscoped.length)?neutral:[])])];}
  if(policies.length>1){const newestByCompany=new Map();for(const p of policies){const companyName=policyCompany(p);if(!companyName)continue;newestByCompany.set(companyName,Math.max(newestByCompany.get(companyName)||0,dateValue(p)));}policies=policies.filter(p=>{const companyName=policyCompany(p);return !companyName||!newestByCompany.get(companyName)||dateValue(p)===newestByCompany.get(companyName);});}
  const drafts=tagged.filter(d=>d.authority==='draft policy');const trace=tagged.map(d=>`${d.id}: ${d.authority}${superseded.has(d.id)?' · superseded':''}`);
  if(!policies.length){const c=drafts[0]||tagged.find(d=>d.authority==='official record')||tagged[0];return{decision:'insufficient_info',evidence:[c.id],trace:[...trace,drafts.length?'Draft criteria are not authoritative.':'No final policy was found.']};}
  const revisions=policies.filter(p=>/\b(?:corrigendum|policy correction|revised policy)\b/i.test(p.text));
  const revisedFields=new Set(revisions.flatMap(p=>extractCriteria(p.text,p.id).map(c=>c.field)));
  let criteria=policies.flatMap(p=>extractCriteria(p.text,p.id)).filter(c=>revisions.some(p=>p.id===c.policyId)||!revisedFields.has(c.field));
  if(policies.some(p=>hasUnparsedRequirement(p.text,extractCriteria(p.text,p.id))))return{decision:'insufficient_info',evidence:policies.filter(p=>extractCriteria(p.text,p.id).length||hasUnparsedRequirement(p.text,[])).map(p=>p.id).slice(0,5),trace:[...trace,'A policy requirement could not be parsed safely.']};
  criteria=criteria.filter(c=>c.value!==null || c.field==='tenth'||c.field==='twelfth'||c.field==='aggregate');
  if(!criteria.length)return{decision:'insufficient_info',evidence:[policies[0].id],trace:[...trace,'No supported criteria were extracted from final policy.']};
  const factDocs=tagged.filter(d=>['official record','official correction'].includes(d.authority)&&!superseded.has(d.id));const facts={};
  for(const d of factDocs)for(const [field,values]of Object.entries(extractFacts(d.text)))for(const value of values)(facts[field]||=[]).push({value,id:d.id,authority:d.authority});
  for(const [field,values]of Object.entries(facts))if(values.some(v=>v.authority==='official correction'))facts[field]=values.filter(v=>v.authority==='official correction');
  const evaluated=criteria.map(c=>({criterion:c,values:facts[c.field]||[]}));
  const fail=evaluated.find(x=>x.values.length&&x.values.every(v=>!compare(v.value,x.criterion)));
  if(fail)return{decision:'ineligible',evidence:[fail.criterion.policyId,fail.values[0].id],trace:[...trace,`${fail.criterion.field} fails the policy criterion.`]};
  const conflict=evaluated.find(x=>new Set(x.values.map(v=>JSON.stringify(v.value))).size>1);
  if(conflict)return{decision:'insufficient_info',evidence:[conflict.criterion.policyId,...conflict.values.map(v=>v.id)].filter((x,i,a)=>a.indexOf(x)===i).slice(0,5),trace:[...trace,`Conflicting official facts for ${conflict.criterion.field}.`]};
  const missing=evaluated.filter(x=>!x.values.length);if(missing.length){const used=[...new Set(evaluated.filter(x=>x.values.length).map(x=>x.criterion.policyId))];const evidence=[...used,...evaluated.filter(x=>x.values.length).map(x=>x.values[0].id)].filter((x,i,a)=>a.indexOf(x)===i).slice(0,5);return{decision:'insufficient_info',evidence:evidence.length?evidence:[policies[0].id],trace:[...trace,`Missing official facts: ${missing.map(x=>x.criterion.field).join(', ')}.`]};}
  const evidence=[...new Set([...evaluated.map(x=>x.criterion.policyId),...evaluated.map(x=>x.values[0].id)])].slice(0,5);
  return{decision:'eligible',evidence,trace:[...trace,'Every extracted final-policy criterion is proven by an official fact.']};
}
export {decide,normalizeDocuments,classify,extractCriteria,extractFacts};
