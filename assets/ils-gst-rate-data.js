(function(root){
  'use strict';
  root.ILS_GST_RATE_DATA = Object.freeze({
    schemaVersion: 1,
    generatedAt: null,
    records: [],
    notifications: [],
    sources: [
      {id:'cbic-tax-information',name:'CBIC Tax Information Portal',url:'https://taxinformation.cbic.gov.in/',authority:'CBIC',purpose:'Primary source for GST notifications, amendments and legislation'},
      {id:'cbic-rate-schedule',name:'CBIC GST Goods and Services Rate Schedule',url:'https://cbic-gst.gov.in/hindi/gst-goods-services-rates.html',authority:'CBIC',purpose:'Rate schedule reference; verify linked notifications and effective dates'},
      {id:'gst-council-notifications',name:'GST Council Rate Notifications',url:'https://gstcouncil.gov.in/cgst-rate-notification',authority:'GST Council',purpose:'Notification index and official notification documents'},
      {id:'gstn-hsn-search',name:'GST Portal Search HSN/SAC',url:'https://services.gst.gov.in/services/searchhsnsac',authority:'GSTN',purpose:'Classification facilitation only; not legally binding'}
    ]
  });
})(typeof window!=='undefined'?window:globalThis);
