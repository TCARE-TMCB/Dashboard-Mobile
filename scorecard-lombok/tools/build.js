const fs=require('fs');
const seed=JSON.parse(fs.readFileSync('data.json','utf8'));seed.sumber='';
let t=fs.readFileSync('template.html','utf8');
t=t.replace('__SEED__',()=>JSON.stringify(seed).replace(/</g,'\\u003c')).replace('/*EXTRACT*/',()=>fs.readFileSync('extract.js','utf8'));
fs.mkdirSync('..',{recursive:true});fs.writeFileSync('../index.html',t);console.log('built',t.length);
