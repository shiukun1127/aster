(function(root){
  'use strict';

  function formatLocalDate(date){
    return [
      date.getFullYear(),
      String(date.getMonth()+1).padStart(2,'0'),
      String(date.getDate()).padStart(2,'0')
    ].join('-');
  }

  function weekStart(value=new Date()){
    const date=new Date(value);
    date.setHours(0,0,0,0);
    date.setDate(date.getDate()-((date.getDay()+6)%7));
    return formatLocalDate(date);
  }

  const api=Object.freeze({formatLocalDate,weekStart});
  if(typeof module==='object'&&module.exports)module.exports=api;
  if(root)root.AsterDateWeek=api;
})(typeof globalThis!=='undefined'?globalThis:this);
