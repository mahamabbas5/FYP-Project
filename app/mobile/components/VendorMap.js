// Map with colour-coded pins (FE-8.3) or a hotspot heatmap (FE-8.4).
// Leaflet + OpenStreetMap tiles inside a WebView (native) or iframe (Expo web): no Google Maps key needed.
import React, { useEffect, useMemo } from 'react';
import { Platform, View } from 'react-native';

const center = (list) => {
  if (!list.length) return [30.3753, 69.3451];                   // Pakistan
  return [list.reduce((a, p) => a + p.lat, 0) / list.length, list.reduce((a, p) => a + p.lng, 0) / list.length];
};

function buildHtml({ mode, vendors, points }) {
  const data = JSON.stringify(mode === 'heat' ? points : vendors.map((v) => ({
    id: v.id, name: v.name, lat: v.lat, lng: v.lng, trust: v.trust_score || 0, badge: v.trust_badge, rating: v.avg_rating,
  }))).replace(/</g, '\\u003c');
  const c = JSON.stringify(center(mode === 'heat' ? points : vendors));
  return `<!DOCTYPE html><html><head><meta name="viewport" content="width=device-width,initial-scale=1">
<link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.css">
<script src="https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.js"></script>
<script src="https://cdnjs.cloudflare.com/ajax/libs/leaflet.heat/0.2.0/leaflet-heat.js"></script>
<style>html,body,#m{height:100%;margin:0}.pin{width:18px;height:18px;border-radius:50%;border:3px solid #fff;box-shadow:0 1px 4px rgba(0,0,0,.45)}
.go{color:#5C4A42;font-weight:700;text-decoration:underline;cursor:pointer}</style></head>
<body><div id="m"></div><script>
var data=${data}, mode=${JSON.stringify(mode)}, map=L.map('m').setView(${c}, ${mode === 'heat' ? 11 : 12});
L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,attribution:'&copy; OpenStreetMap contributors'}).addTo(map);
function openVendor(id){ if(window.ReactNativeWebView){window.ReactNativeWebView.postMessage(String(id));} else {window.parent.postMessage({vendorId:id},'*');} }
function color(t){return t>=75?'#2E7D5B':t>=60?'#C77D00':'#C0392B';}
if(mode==='heat'){ L.heatLayer(data.map(function(p){return [p.lat,p.lng,p.weight];}),{radius:28,blur:22,maxZoom:15}).addTo(map); }
else { data.forEach(function(v){
  var icon=L.divIcon({className:'',html:'<div class="pin" style="background:'+color(v.trust)+'"></div>',iconSize:[18,18],iconAnchor:[9,9]});
  var el=document.createElement('div'); var b=document.createElement('b'); b.textContent=v.name; el.appendChild(b);
  el.appendChild(document.createElement('br')); el.appendChild(document.createTextNode('Trust '+v.trust+' | '+v.badge+' | '+v.rating+'*'));
  el.appendChild(document.createElement('br')); var a=document.createElement('span'); a.className='go'; a.textContent='View details'; a.onclick=function(){openVendor(v.id);}; el.appendChild(a);
  L.marker([v.lat,v.lng],{icon:icon}).addTo(map).bindPopup(el); }); }
</script></body></html>`;
}

export default function VendorMap({ mode = 'pins', vendors = [], points = [], onOpenVendor }) {
  const html = useMemo(() => buildHtml({ mode, vendors, points }), [mode, vendors, points]);

  useEffect(() => {
    if (Platform.OS !== 'web') return undefined;
    const handler = (e) => { if (e.data && e.data.vendorId) onOpenVendor && onOpenVendor(e.data.vendorId); };
    window.addEventListener('message', handler);
    return () => window.removeEventListener('message', handler);
  }, [onOpenVendor]);

  if (Platform.OS === 'web') {
    return <View style={{ flex: 1 }}><iframe title="map" srcDoc={html} style={{ border: 0, width: '100%', height: '100%' }} /></View>;
  }
  const { WebView } = require('react-native-webview');          // loaded lazily so web builds don't need it
  return (
    <WebView
      key={mode} originWhitelist={['*']} source={{ html }} style={{ flex: 1 }}
      onMessage={(e) => onOpenVendor && onOpenVendor(Number(e.nativeEvent.data))}
    />
  );
}
