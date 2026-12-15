(function(){
  'use strict';
  const QRMP_22 = [
    'Chhattisgarh','Madhya Pradesh','Gujarat','Maharashtra','Karnataka','Goa','Kerala',
    'Tamil Nadu','Telangana','Andhra Pradesh','Dadra and Nagar Haveli and Daman and Diu',
    'Puducherry','Andaman and Nicobar Islands','Lakshadweep'
  ];
  const QRMP_24 = [
    'Himachal Pradesh','Punjab','Uttarakhand','Haryana','Rajasthan','Uttar Pradesh','Bihar',
    'Sikkim','Arunachal Pradesh','Nagaland','Manipur','Mizoram','Tripura','Meghalaya',
    'Assam','West Bengal','Jharkhand','Odisha','Jammu and Kashmir','Ladakh','Chandigarh','Delhi'
  ];
  const stateKey = value => String(value ?? '').trim().toLowerCase().replace(/\s+/g,' ');
  const pad = value => String(value).padStart(2,'0');

  function getQrmpDueDay(state){
    const key=stateKey(state);
    if(!key) throw new Error('Select the State/UT of the principal place of business for quarterly GSTR-3B.');
    const group22=QRMP_22.some(value=>stateKey(value)===key);
    if(group22) return 22;
    const group24=QRMP_24.some(value=>stateKey(value)===key);
    if(group24) return 24;
    throw new Error('Select a valid Indian State/UT to calculate the QRMP GSTR-3B planning date.');
  }

  function getPlanningDueDate({returnType,pattern,periodEndMonth,periodEndYear,state}={}){
    const month=Number(periodEndMonth),year=Number(periodEndYear);
    if(!Number.isInteger(month)||month<1||month>12||!Number.isInteger(year)||year<2020||year>2100) {
      throw new Error('Enter a valid tax-period end month and year.');
    }
    if(!['gstr1','gstr3b'].includes(returnType)) throw new Error('Select GSTR-1 or GSTR-3B.');
    if(!['monthly','quarterly'].includes(pattern)) throw new Error('Select a valid filing pattern.');
    if(pattern==='quarterly' && ![3,6,9,12].includes(month)) {
      throw new Error('Quarterly GST returns require a quarter-end tax period: March, June, September or December.');
    }
    const dueYear=month===12?year+1:year;
    const dueMonth=month===12?1:month+1;
    let dueDay;
    if(returnType==='gstr1') dueDay=pattern==='monthly'?11:13;
    else if(pattern==='monthly') dueDay=20;
    else dueDay=getQrmpDueDay(state);
    return dueYear+'-'+pad(dueMonth)+'-'+pad(dueDay);
  }

  function addCalendarDays(dateString,days){
    const match=/^(\d{4})-(\d{2})-(\d{2})$/.exec(String(dateString ?? ''));
    const count=Number(days);
    if(!match||!Number.isInteger(count)||count<0) throw new Error('Enter a valid calendar date and non-negative whole-day interval.');
    const year=Number(match[1]),month=Number(match[2]),day=Number(match[3]);
    const date=new Date(Date.UTC(year,month-1,day));
    if(date.getUTCFullYear()!==year||date.getUTCMonth()!==month-1||date.getUTCDate()!==day) throw new Error('Enter a valid calendar date.');
    date.setUTCDate(date.getUTCDate()+count);
    return date.getUTCFullYear()+'-'+pad(date.getUTCMonth()+1)+'-'+pad(date.getUTCDate());
  }

  window.ILS_GST_DATES = {
    qrmpGroups:{'22':QRMP_22.slice(),'24':QRMP_24.slice()},
    getQrmpDueDay,
    getPlanningDueDate,
    addCalendarDays
  };
})();