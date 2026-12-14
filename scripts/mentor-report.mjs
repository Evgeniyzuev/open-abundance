// Build a standalone interactive report without shipping the simulator to the app.
import { defaults, offers, rewards, simulate } from "./mentor-economy.mjs";
import { DAILY_CORE_RATE, normalizePercent, calculateDailyIncome } from "../lib/coreCalculator.ts";
import { CORE_LEVEL_THRESHOLDS, levelForCore } from "../lib/wishPrice.ts";

console.log(`<!doctype html><html lang="ru"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Экономика реалити · Open Abundance</title>
<style>
*{box-sizing:border-box}body{margin:auto;padding:20px;max-width:980px;background:#eff4fa;color:#192841;font:16px/1.5 system-ui}h1{font-size:clamp(26px,5vw,42px);line-height:1.08;margin:14px 0}small{color:#56667f}section,article{background:white;border-radius:22px;padding:20px;margin-top:16px}main,section{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,290px),1fr));gap:14px}label,div{display:flex;justify-content:space-between;align-items:center;gap:8px}input{width:37%;accent-color:#305ddb}input[type=checkbox]{width:20px;height:20px}b{white-space:nowrap}h2{margin:0}strong{font-size:30px;color:#234cc2}article+article strong{color:#087564}div{border-bottom:1px solid #edf1f8;padding:5px 0}svg{width:100%;margin:12px 0}button,select{background:#234cc2;color:white;padding:10px;border:none;border-radius:12px;font:inherit}p{margin:10px 0}aside{color:#92400e;margin-top:16px}
</style>
<small>OPEN ABUNDANCE · МОДЕЛЬ РЕАЛИТИ</small>
<h1>Сколько желаний станут заказами?</h1>
<p>Дни 1–22 по сценарию. Дальше — эксперимент с вымышленными покупателями. Это не прогноз дохода.</p>
<section id="controls"><label>С начала истории<select id="days"><option>30</option><option selected>90</option><option>180</option><option>365</option></select></label></section>
<main id="cards"></main><aside id="blocked"></aside>
<p><button id="save">Скачать журнал JSON</button></p>
<small>В каждую категорию за неделю приходят новые покупатели. Бюджет распределён равномерно от нуля до заданного предела. Прирост от подбора сравнивается с теми же условиями без подбора. Оборот включает день 17 и сделки героев. Расходы на материалы, налоги и комиссии не моделируются. С 23-го дня доход Core 0,0633% в сутки остаётся в ядре. Новых наград за задания нет.</small>
<script>
const {defaults,offers,rewards,DAILY_CORE_RATE,CORE_LEVEL_THRESHOLDS}=${JSON.stringify({ defaults, offers, rewards, DAILY_CORE_RATE, CORE_LEVEL_THRESHOLDS })};
function finiteNumber(value){return Number.isFinite(value)?value:0}
${normalizePercent}
${calculateDailyIncome}
${levelForCore}
${simulate}
const controls=document.querySelector('#controls'),cfg={...defaults};
for(const [key,label,max,unit] of [
['wishes','Желаний в неделю на услугу',100,''],['budget','Предел бюджета',100,' $'],
['consent','Разрешили подбор',100,'%'],['ready','Готовы заказать',100,'%'],
['match','Нашли исполнителя',100,'%'],['completion','Завершили заказ',100,'%'],
['invest','В Core от продаж · Марк 40%, Алина 20%'],['peer','Покупки друг у друга'],['referral','Подбор по желаниям']]){
const row=document.createElement('label');
row.innerHTML=label+(max?'<input type="range" min="0" max="'+max+'" value="'+(key==='budget'?25:cfg[key])+'"><b></b>':'<input type="checkbox" checked>');
controls.append(row);
const field=row.querySelector('input');
function sync(){cfg[key]=max?Number(field.value)*(key==='budget'?100:1):field.checked;if(max)row.querySelector('b').textContent=field.value+unit}
field.oninput=sync;sync()
}
const usd=v=>'$'+(v/100).toFixed(2);
function draw(){
cfg.days=Number(document.querySelector('#days').value);
const result=simulate(cfg),last=result.timeline.at(-1),base=simulate({...cfg,referral:false}).timeline.at(-1);
const peak=Math.max(last.mark.core,last.alina.core);
document.querySelector('#cards').innerHTML=['mark','alina'].map(n=>{
const a=last[n],o=offers[n],row=(k,v)=>'<div>'+k+'<b>'+v+'</b></div>';
const line=result.timeline.map((r,i)=>i*300/(cfg.days-1)+','+(88-84*r[n].core/peak)).join(' ');
return '<article><h2>'+(n==='mark'?'Марк':'Алина')+' · ур. '+a.level+'</h2><small>'+o.wish+' → '+o.service+' за '+usd(o.price)+'</small><p><strong>'+usd(a.core)+'</strong> Core</p><svg viewBox="0 0 300 92"><polyline points="'+line+'" stroke="'+(n==='mark'?'#305ddb':'#087564')+'" stroke-width="3" fill="none"/></svg>'+
row('Wallet',usd(a.wallet))+row('Вложено из продаж',usd(a.invested))+row('Доход Core с дня 23',usd(a.interest))+row('Оборот продаж · '+a.orders,usd(a.sales))+row('Покупки',usd(a.purchases))+row('Продано другому герою',usd(a.peerSales))+row('Прирост продаж с подбором',usd(a.sales-base[n].sales))+
'<p><b>Подбор с дня 23</b></p>'+[['Желаний','wishes'],['С разрешением','shared'],['Готовы заказать','ready'],['Хватает бюджета','funded'],['Совпадений','matched'],['Принято в работу','accepted'],['Выполнено','completed']].map(([label,key])=>row(label,a[key])).join('')+row('От этих заказов',usd(a.completed*o.price))+'</article>'
}).join('');
document.querySelector('#blocked').textContent=result.events.filter(e=>e.status==='insufficient').map(e=>'День '+e.day+'. '+(e.buyer==='mark'?'Марку':'Алине')+' не хватило средств на заказ за '+usd(e.price)+'.').join(' ');
document.querySelector('#save').onclick=()=>{const link=document.createElement('a');link.href=URL.createObjectURL(new Blob([JSON.stringify(result,null,2)],{type:'application/json'}));link.download='reality.json';link.click();setTimeout(()=>URL.revokeObjectURL(link.href),1000)}
}
controls.oninput=draw;draw();
</script></html>`);
