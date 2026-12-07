const fs=require('fs');
const seed=JSON.parse(fs.readFileSync('data.json','utf8'));seed.sumber='';
let t=fs.readFileSync('template.html','utf8');
t=t.replace('__SEED__',()=>JSON.stringify(seed).replace(/</g,'\\u003c')).replace(/__BGPPT__/g,()=>fs.readFileSync('bg_ppt.jpg').toString('base64')).replace(/__LOGOPPT__/g,()=>fs.readFileSync('logo_ppt.png').toString('base64')).replace(/__LOGO__/g,()=>'data:image/webp;base64,'+fs.readFileSync('logo160.webp').toString('base64')).replace(/__FAV__/g,()=>'data:image/png;base64,'+fs.readFileSync('fav64.png').toString('base64')).replace('__GEO__',()=>fs.readFileSync('lombok_geo.json','utf8').replace(/</g,'\\u003c')).replace('/*EXTRACT*/',()=>fs.readFileSync('extract.js','utf8'));
fs.mkdirSync('..',{recursive:true});fs.writeFileSync('../index.html',t);console.log('built',t.length);
