/* ==========================================================================
   Crea3D · Relación automática de clientes
   Este archivo lo usan clientes.html, cotizacion.html y servicios.html.
   - Cuando se guarda algo en Cotizaciones o en Servicios/Mantenimiento,
     el cliente se crea o se actualiza solo en la base de Clientes.
   - Al escribir el nombre de un cliente que ya existe, llena sus datos.
   ========================================================================== */
(function(){
  if(window.C3C)return;
  const C3C=window.C3C={CLIENTES:[],REG:[],listos:{cli:false,serv:false,cot:false}};
  const CFG={apiKey:"AIzaSyDE7NjpVdfL3uSfynv4RzDyGYT9jtY6kZ8",authDomain:"crea3d-pedidos.firebaseapp.com",projectId:"crea3d-pedidos",storageBucket:"crea3d-pedidos.firebasestorage.app",messagingSenderId:"1018801484372",appId:"1:1018801484372:web:1ba0cd28cbbba6f605b3c1"};
  const COL='clientes';
  let db=null,opts={},regServ=[],regCot=[];

  /* ---------- utilidades ---------- */
  const norm=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9ñ ]/g,' ').replace(/\s+/g,' ').trim();
  const digitos=s=>String(s||'').replace(/\D/g,'');
  const tel10=s=>{const d=digitos(s);return d.length>=8?d.slice(-10):'';};
  function fechaISO(f){
    if(!f)return'';f=String(f).trim();
    if(/^\d{4}-\d{2}-\d{2}/.test(f))return f.slice(0,10);
    const m=f.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
    return m?m[3]+'-'+m[2].padStart(2,'0')+'-'+m[1].padStart(2,'0'):'';
  }
  const esEmpresa=(n,rfc)=>/\b(s\.?\s?a\.?|s\.?\s?de\s?r\.?\s?l\.?|c\.?\s?v\.?|s\.?\s?c\.?|a\.?\s?c\.?|sapi|ferreter[ií]a|escuela|universidad|tienda|taller|grupo|comercializadora)\b/i.test(n||'')||/^[A-ZÑ&]{3}\d{6}[A-Z0-9]{3}$/.test(String(rfc||'').toUpperCase());
  function partirNombre(full,rfc){
    if(esEmpresa(full,rfc))return{nombre:String(full||'').trim(),apellido:''};
    const p=String(full||'').trim().split(/\s+/).filter(Boolean);
    if(p.length<=1)return{nombre:p[0]||'',apellido:''};
    if(p.length===2)return{nombre:p[0],apellido:p[1]};
    if(p.length===3)return{nombre:p[0],apellido:p.slice(1).join(' ')};
    return{nombre:p.slice(0,p.length-2).join(' '),apellido:p.slice(-2).join(' ')};
  }
  function marcaNormal(m){
    const n=norm(m);if(!n)return'';
    const t={'bambu':'Bambu Lab','creality':'Creality','ender':'Creality','anycubic':'Anycubic','kobra':'Anycubic','elegoo':'Elegoo','prusa':'Prusa','flashforge':'Flashforge','flash forge':'Flashforge','artillery':'Artillery','sovol':'Sovol'};
    for(const k in t)if(n.includes(k))return t[k];
    return String(m).trim().replace(/\b\w/g,c=>c.toUpperCase());
  }
  const clavesDe=(nombre,tel)=>{const k=[];const t=tel10(tel);if(t)k.push('t:'+t);const n=norm(nombre);if(n)k.push('n:'+n);return k;};
  const nombreCompleto=c=>((c.nombre||'')+' '+(c.apellido||'')).trim()||'Sin nombre';
  function hash(s){let h=5381;for(let i=0;i<s.length;i++)h=((h*33)^s.charCodeAt(i))>>>0;return h.toString(36);}
  // Llave única de cada registro: si se corrige el registro, cambia la llave y se toma como dato nuevo
  const llaveReg=r=>r.origen+'|'+(r.rid||r.folio||'')+'|'+hash([norm(r.nombre),tel10(r.tel),norm(r.correo),norm(r.dir),norm(r.cp),norm(r.rfc),norm(r.marca),norm(r.modelo)].join('~'));

  Object.assign(C3C,{norm,digitos,tel10,fechaISO,partirNombre,esEmpresa,marcaNormal,clavesDe,nombreCompleto,llaveReg});

  /* ---------- leer registros de los otros módulos ---------- */
  function regDeServicios(d){
    const out=[];
    (d.servicios||[]).forEach(s=>{if(!s||!(s.cliente||'').trim())return;
      out.push({origen:'servicios',ic:'🖨️',tipo:s.tipoServicio||'Servicio de impresión',desc:[s.tipoPieza,s.descripcion].filter(Boolean).join(' · '),
        fecha:fechaISO(s.fecha),monto:s.precioTotal||s.precio||0,estado:s.estado||'',folio:s.id||'',rid:s.id||'',nombre:s.cliente,tel:s.telefono||''});});
    (d.mantenimiento||[]).forEach(m=>{if(!m||!(m.cliente||'').trim())return;
      const eq=[m.marca,m.modelo].filter(Boolean).join(' ');
      out.push({origen:'mantenimiento',ic:'🔧',tipo:(m.motivos&&m.motivos.length?m.motivos.join(' / '):'Mantenimiento'),desc:[eq,m.problema].filter(Boolean).join(' — '),
        fecha:fechaISO(m.fecha),monto:m.costoTotal||0,estado:m.estado||'',folio:m.id||'',rid:m.id||'',nombre:m.cliente,tel:m.telefono||'',correo:m.correo||'',dir:m.direccion||'',marca:m.marca||'',modelo:m.modelo||''});});
    return out;
  }
  function regDeCotizaciones(docs){
    return docs.filter(d=>d&&d.cli&&(d.cli.nombre||'').trim()).map(d=>{
      const its=(d.items||[]).map(i=>i.desc).filter(Boolean);
      return{origen:'cotizacion',ic:'🧾',tipo:'Cotización',desc:(d.cot&&d.cot.titulo)||its.slice(0,3).join(', '),
        fecha:fechaISO(d.cot&&d.cot.fecha),monto:(d.totals&&d.totals.total)||0,estado:d.estado==='autorizado'?'Autorizada':(d.estado==='enviado'?'Enviada':''),
        folio:d.cot&&d.cot.num?'N° '+d.cot.num:'',rid:d._id||'',nombre:d.cli.nombre,tel:d.cli.tel||'',correo:d.cli.email||'',dir:d.cli.dir||'',cp:d.cli.cp||'',rfc:(d.cli.rfc||'').toUpperCase()};
    });
  }
  function regDeCotizador(){
    try{const h=JSON.parse(localStorage.getItem('crea3d_history3')||'[]');
      return h.filter(q=>q&&q.client&&q.client!=='(sin cliente)').map(q=>({origen:'cotizador',ic:'🖨️',tipo:'Cotización impresión 3D',desc:q.part&&q.part!=='(sin nombre)'?q.part:'',
        fecha:fechaISO(q.date),monto:q.total||0,estado:q.status==='accepted'?'Aceptada':'',folio:q.num||'',rid:q.num||'',nombre:q.client,tel:''}));
    }catch(e){return[];}
  }
  C3C.regDeServicios=regDeServicios;C3C.regDeCotizaciones=regDeCotizaciones;

  /* ---------- a qué cliente pertenece cada registro ---------- */
  function asignar(){
    const porTel={},porNom={};
    C3C.CLIENTES.forEach(c=>(c.claves||[]).forEach(k=>{const t=k.startsWith('t:')?porTel:porNom;if(!t[k])t[k]=c;}));
    // Folios que ya se habían ligado a un cliente (si cambian sus datos, sigue siendo el mismo cliente)
    const porFolio={};
    C3C.CLIENTES.forEach(c=>(c.vistos||[]).forEach(v=>{const f=v.slice(0,v.lastIndexOf('|'));if(!/\|$/.test(f)&&!porFolio[f])porFolio[f]=c;}));
    const tieneTel=c=>(c.claves||[]).some(k=>k.startsWith('t:'));
    const mapa=new Map(),sueltos=[];
    C3C.REG.forEach(r=>{
      const t=tel10(r.tel),n=norm(r.nombre);let c=null;
      const f=r.origen+'|'+(r.rid||r.folio||'');
      if((r.rid||r.folio)&&porFolio[f]&&!porFolio[f].oculto)c=porFolio[f];
      else if(t&&porTel['t:'+t])c=porTel['t:'+t];
      else if(n&&porNom['n:'+n]&&(!t||!tieneTel(porNom['n:'+n])))c=porNom['n:'+n];
      if(c){if(!mapa.has(c.id))mapa.set(c.id,[]);mapa.get(c.id).push(r);}else sueltos.push(r);
    });
    return{mapa,sueltos};
  }
  C3C.asignar=asignar;

  /* ---------- crear / actualizar clientes ---------- */
  let ocupado=false,otraVez=false,timer=null;
  function programar(){clearTimeout(timer);timer=setTimeout(()=>sincronizar(false),700);}
  async function sincronizar(manual){
    const L=C3C.listos;
    if(!db||!L.cli||!L.serv||!L.cot)return null;
    if(ocupado){otraVez=true;return null;}
    ocupado=true;let res={nuevos:0,actualizados:0};
    try{
      const {mapa,sueltos}=asignar();
      const batch=db.batch();let n=0;const ahora=Date.now();
      // 1) Clientes nuevos (se agrupan los registros con el mismo teléfono o nombre)
      const grupos=[],idx={};
      sueltos.forEach(r=>{
        const ks=clavesDe(r.nombre,r.tel);let g=null;
        for(const k of ks)if(idx[k]){g=idx[k];break;}
        if(!g){g={regs:[],claves:new Set()};grupos.push(g);}
        g.regs.push(r);ks.forEach(k=>{g.claves.add(k);idx[k]=g;});
      });
      grupos.forEach(g=>{
        const regs=g.regs.slice().sort((a,b)=>(b.fecha||'').localeCompare(a.fecha||''));
        const de=campo=>{const r=regs.find(x=>x[campo]);return r?r[campo]:'';};
        const marcas=[...new Set(regs.filter(r=>r.marca).map(r=>marcaNormal(r.marca)))];
        const modelos=[...new Set(regs.filter(r=>r.modelo).map(r=>r.modelo.trim()))];
        const nom=partirNombre(regs[0].nombre,de('rfc'));
        const claves=[...g.claves];
        const id='auto_'+(claves.find(k=>k.startsWith('t:'))||claves[0]).replace(/[^a-z0-9]/gi,'_').slice(0,80);
        batch.set(db.collection(COL).doc(id),{nombre:nom.nombre,apellido:nom.apellido,telefono:de('tel'),correo:de('correo'),direccion:de('dir'),cp:de('cp'),rfc:de('rfc'),
          tieneImp:marcas.length||regs.some(r=>r.origen==='mantenimiento')?'si':'',marcas,modeloImp:modelos.join(', '),notas:'',extras:[],claves,
          vistos:regs.map(llaveReg),origen:'auto',oculto:false,creado:ahora,act:ahora},{merge:true});
        n++;res.nuevos++;
      });
      // 2) Clientes que ya existen: lo nuevo que se capture en otros módulos actualiza sus datos
      C3C.CLIENTES.forEach(c=>{
        const regs=(mapa.get(c.id)||[]).slice().sort((a,b)=>(a.fecha||'').localeCompare(b.fecha||''));
        if(!regs.length)return;
        const primeraVez=!Array.isArray(c.vistos);
        const vistos=new Set(c.vistos||[]);
        const v={telefono:c.telefono||'',correo:c.correo||'',direccion:c.direccion||'',cp:c.cp||'',rfc:c.rfc||'',modeloImp:c.modeloImp||'',tieneImp:c.tieneImp||''};
        let marcas=[...(c.marcas||[])];
        const poner=(campo,val,nuevo)=>{
          val=String(val||'').trim();if(!val)return;
          const igual=campo==='telefono'?tel10(val)===tel10(v[campo]):norm(val)===norm(v[campo]);
          if(igual)return;
          if(nuevo||!v[campo].trim())v[campo]=val;
        };
        const nuevosRegs=[];
        regs.forEach(r=>{
          const k=llaveReg(r);const nuevo=!primeraVez&&!vistos.has(k);
          if(nuevo)nuevosRegs.push(r);
          poner('telefono',r.tel,nuevo);poner('correo',r.correo,nuevo);poner('direccion',r.dir,nuevo);poner('cp',r.cp,nuevo);poner('rfc',r.rfc,nuevo);
          if(r.marca){const m=marcaNormal(r.marca);if(!marcas.includes(m))marcas.push(m);}
          if(r.modelo){const mods=v.modeloImp.split(',').map(x=>x.trim()).filter(Boolean);if(!mods.some(x=>norm(x)===norm(r.modelo))){mods.push(r.modelo.trim());v.modeloImp=mods.join(', ');}}
          if(r.origen==='mantenimiento'&&(v.tieneImp===''||(nuevo&&v.tieneImp==='no')))v.tieneImp='si';
          vistos.add(k);
        });
        if(marcas.length&&v.tieneImp==='')v.tieneImp='si';
        const up={};
        Object.keys(v).forEach(f=>{if(v[f]!==(c[f]||''))up[f]=v[f];});
        if(marcas.length!==(c.marcas||[]).length)up.marcas=marcas;
        const ks=new Set(c.claves||[]);regs.forEach(r=>clavesDe(r.nombre,r.tel).forEach(k=>ks.add(k)));
        if(ks.size!==(c.claves||[]).length)up.claves=[...ks];
        if(primeraVez||vistos.size!==(c.vistos||[]).length)up.vistos=[...vistos].slice(-3000);
        if(Object.keys(up).length){
          const cambioReal=Object.keys(up).some(f=>f!=='vistos'&&f!=='claves');
          up.act=ahora;batch.update(db.collection(COL).doc(c.id),up);n++;
          if(cambioReal)res.actualizados++;
        }
      });
      if(n){await batch.commit();if(opts.aviso&&(res.nuevos||res.actualizados))opts.aviso(res);}
    }catch(e){console.error('Clientes:',e);res=null;}
    ocupado=false;
    if(otraVez){otraVez=false;programar();}
    return res;
  }
  C3C.sincronizar=sincronizar;

  /* ---------- escuchar la nube ---------- */
  function juntar(){C3C.REG=[...regServ,...regCot,...regDeCotizador()];}
  C3C.iniciar=function(o){
    if(db)return;opts=o||{};
    try{if(!firebase.apps.length)firebase.initializeApp(CFG);db=firebase.firestore();}catch(e){console.error('Clientes: sin Firebase',e);return;}
    const avisar=()=>{if(opts.alCambiar)opts.alCambiar();};
    db.collection(COL).onSnapshot(snap=>{
      C3C.CLIENTES=snap.docs.map(d=>Object.assign({id:d.id},d.data()));
      C3C.listos.cli=true;avisar();llenarLista();programar();
    },e=>console.error('Clientes:',e));
    db.doc('inventario/servicios_mant').onSnapshot(snap=>{
      regServ=snap.exists?regDeServicios(snap.data()):[];C3C.listos.serv=true;juntar();avisar();programar();
    },e=>console.error('Clientes (servicios):',e));
    db.collection('cotizaciones').onSnapshot(snap=>{
      regCot=regDeCotizaciones(snap.docs.map(d=>Object.assign({_id:d.id},d.data())));C3C.listos.cot=true;juntar();avisar();programar();
    },e=>console.error('Clientes (cotizaciones):',e));
  };
  C3C.recargarLocal=function(){juntar();};

  /* ---------- llenar datos al escribir el nombre ---------- */
  const enlaces=[];
  function opcionesClientes(){
    const vis=C3C.CLIENTES.filter(c=>!c.oculto);
    const cuenta={};vis.forEach(c=>{const n=nombreCompleto(c);cuenta[n]=(cuenta[n]||0)+1;});
    return vis.map(c=>{const n=nombreCompleto(c);return{c,valor:cuenta[n]>1&&c.telefono?n+' ('+c.telefono+')':n};})
      .sort((a,b)=>a.valor.localeCompare(b.valor));
  }
  function llenarLista(){
    if(!enlaces.length)return;
    let dl=document.getElementById('c3c-clientes');
    if(!dl){dl=document.createElement('datalist');dl.id='c3c-clientes';document.body.appendChild(dl);}
    const esc=s=>String(s).replace(/[&<>"]/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[ch]));
    dl.innerHTML=opcionesClientes().map(o=>'<option value="'+esc(o.valor)+'">'+esc([o.c.telefono,o.c.rfc].filter(Boolean).join(' · '))+'</option>').join('');
  }
  /* campos: {nombre:'id', tel:'id', correo:'id', dir:'id', cp:'id', rfc:'id', marca:'id', modelo:'id'} */
  C3C.autocompletar=function(campos){
    const inp=document.getElementById(campos.nombre);if(!inp)return;
    enlaces.push(campos);inp.setAttribute('list','c3c-clientes');inp.setAttribute('autocomplete','off');
    llenarLista();
    inp.addEventListener('input',()=>{
      const val=inp.value.trim();if(!val)return;
      const o=opcionesClientes().find(x=>x.valor===val);if(!o)return;
      const c=o.c;
      if(o.valor!==nombreCompleto(c))inp.value=nombreCompleto(c);
      const datos={tel:c.telefono,correo:c.correo,dir:c.direccion,cp:c.cp,rfc:c.rfc,marca:(c.marcas||[])[0]||'',modelo:(c.modeloImp||'').split(',')[0].trim()};
      let n=0;
      Object.keys(datos).forEach(k=>{
        const el=campos[k]&&document.getElementById(campos[k]);
        if(el&&datos[k]&&!String(el.value||'').trim()){el.value=datos[k];el.dispatchEvent(new Event('input',{bubbles:true}));n++;}
      });
      if(n)aviso('👥 Datos de '+nombreCompleto(c)+' llenados desde Clientes');
    });
  };
  function aviso(msg){
    let t=document.getElementById('c3c-aviso');
    if(!t){t=document.createElement('div');t.id='c3c-aviso';t.style.cssText='position:fixed;left:50%;bottom:24px;transform:translateX(-50%);background:#4f46e5;color:#fff;padding:11px 18px;border-radius:12px;font:600 14px -apple-system,Segoe UI,Roboto,Arial,sans-serif;z-index:99999;box-shadow:0 6px 20px rgba(0,0,0,.25);transition:opacity .3s;pointer-events:none';document.body.appendChild(t);}
    t.textContent=msg;t.style.opacity='1';clearTimeout(t._t);t._t=setTimeout(()=>t.style.opacity='0',2600);
  }
  C3C.avisoFlotante=aviso;
})();
