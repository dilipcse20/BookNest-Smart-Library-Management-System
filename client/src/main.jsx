import { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { io } from 'socket.io-client';
import QRCode from 'qrcode';
import './style.css';

const URL_ = import.meta.env.VITE_API_URL || 'http://localhost:5000';
const socket = io(URL_);
async function api(path, body) {
  const token = JSON.parse(sessionStorage.getItem('user'))?.token;
  const r = await fetch(`${URL_}/api${path}`, { method: body ? 'POST' : 'GET', headers: { 'Content-Type': 'application/json', ...(token && { Authorization: `Bearer ${token}` }) }, body: body && JSON.stringify(body) });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(data.message || 'Request failed');
  return data;
}
const local = (ms) => new Date(ms - new Date(ms).getTimezoneOffset() * 60000).toISOString().slice(0, 16);
const next = Math.ceil(Date.now() / 1800000) * 1800000;

function Login({ done, say }) {
  const [isNew, setNew] = useState(false);
  const submit = (e) => { e.preventDefault(); api(isNew ? '/register' : '/login', Object.fromEntries(new FormData(e.target))).then(done).catch(say); };
  return <form onSubmit={submit} className="panel">
    <h2>{isNew ? 'Create account' : 'Log in'}</h2>
    {isNew && <input name="name" placeholder="Name" required />}
    <input name="email" type="email" placeholder="Email" required />
    <input name="password" type="password" placeholder="Password" minLength="8" required />
    <button>{isNew ? 'Create account' : 'Log in'}</button>
    <button type="button" className="link" onClick={() => setNew(!isNew)}>{isNew ? 'I have an account' : 'I am new here'}</button>
  </form>;
}

function Pass({ b, reload, say }) {
  const [src, setSrc] = useState('');
  useEffect(() => { QRCode.toDataURL(b.code).then(setSrc); }, [b.code]);
  return <div className="panel">
    <h3>{b.location.name}, bay {b.slot.code}</h3>
    <p>{b.vehicle}. {new Date(b.start).toLocaleString()} to {new Date(b.end).toLocaleString()}. ₹{b.amount}. Status: {b.status}</p>
    {['booked', 'in'].includes(b.status) && <><img src={src} alt="Entry QR code" width="140" /><p>Code: {b.code}</p></>}
    {b.status === 'booked' && <button onClick={() => api(`/bookings/${b._id}/cancel`, {}).then(reload).catch(say)}>Cancel booking</button>}
  </div>;
}

function Customer({ say }) {
  const [places, setPlaces] = useState([]), [slots, setSlots] = useState([]), [mine, setMine] = useState([]);
  const [f, setF] = useState({ location: '', start: local(next), end: local(next + 3600000), type: 'car', vehicle: '', ev: false, accessible: false, slotId: '' });
  const set = (k, v) => setF((o) => ({ ...o, [k]: v, ...(k !== 'slotId' && { slotId: '' }) }));
  const times = () => ({ start: new Date(f.start).toISOString(), end: new Date(f.end).toISOString() });
  const load = () => {
    api('/bookings').then(setMine).catch(say);
    if (f.location && f.start && f.end) api(`/locations/${f.location}/slots?${new URLSearchParams(times())}`).then(setSlots).catch((e) => { setSlots([]); say(e); });
  };
  useEffect(() => { api('/locations').then((p) => { setPlaces(p); set('location', p[0]?._id || ''); }).catch(say); }, []);
  useEffect(() => { load(); socket.on('changed', load); return () => socket.off('changed', load); }, [f.location, f.start, f.end]);
  const book = (e) => { e.preventDefault(); api('/bookings', { ...f, ...times() }).then(() => { say({ message: 'Bay booked' }); set('slotId', ''); load(); }).catch(say); };
  const fits = (s) => s.free && s.type === f.type && s.ev === f.ev && s.accessible === f.accessible;
  return <>
    <form onSubmit={book} className="panel">
      <select value={f.location} onChange={(e) => set('location', e.target.value)}>{places.map((p) => <option key={p._id} value={p._id}>{p.name}, ₹{p.rate}/hour</option>)}</select>
      <label>Arrive<input type="datetime-local" step="1800" value={f.start} onChange={(e) => set('start', e.target.value)} required /></label>
      <label>Leave<input type="datetime-local" step="1800" value={f.end} onChange={(e) => set('end', e.target.value)} required /></label>
      <select value={f.type} onChange={(e) => set('type', e.target.value)}><option value="car">Car</option><option value="bike">Bike</option></select>
      <input placeholder="Vehicle number" value={f.vehicle} onChange={(e) => setF({ ...f, vehicle: e.target.value })} required />
      {['ev', 'accessible'].map((k) => <label key={k} className="check"><input type="checkbox" checked={f[k]} onChange={(e) => set(k, e.target.checked)} />{k === 'ev' ? 'Need EV charging' : 'Need accessible bay'}</label>)}
      <p>Pick a bay, or leave it to get the nearest one.</p>
      <div className="lot">{slots.map((s) => <button type="button" key={s._id} disabled={!fits(s)} aria-pressed={f.slotId === s._id} onClick={() => set('slotId', f.slotId === s._id ? '' : s._id)}>{s.code}{s.ev && ' ⚡'}{s.accessible && ' ♿'}</button>)}</div>
      <button>Book bay</button>
    </form>
    <h2>My bookings</h2>
    {mine.length ? mine.map((b) => <Pass key={b._id} b={b} reload={load} say={say} />) : <p>No bookings yet.</p>}
  </>;
}

function Admin({ say }) {
  const [stats, setStats] = useState({}), [code, setCode] = useState('');
  const load = () => api('/stats').then(setStats).catch(say);
  useEffect(() => { load(); socket.on('changed', load); return () => socket.off('changed', load); }, []);
  return <>
    <div className="panel">{Object.entries(stats).map(([k, v]) => <p key={k}>{k}: <b>{v}</b></p>)}</div>
    <form className="panel" onSubmit={(e) => { e.preventDefault(); api('/gate', { code }).then((r) => { say(r); setCode(''); }).catch(say); }}>
      <h2>Gate</h2><input value={code} onChange={(e) => setCode(e.target.value)} placeholder="Booking code" required /><button>Check in or out</button>
    </form>
  </>;
}

function App() {
  const [user, setUser] = useState(() => JSON.parse(sessionStorage.getItem('user')));
  const [msg, setMsg] = useState('');
  const say = (e) => setMsg(e.message);
  const save = (u) => { u ? sessionStorage.setItem('user', JSON.stringify(u)) : sessionStorage.removeItem('user'); setUser(u); setMsg(''); };
  return <main>
    <header><h1>SmartPark</h1>{user && <button onClick={() => save(null)}>Log out</button>}</header>
    <p role="status">{msg}</p>
    {!user ? <Login done={save} say={say} /> : user.role === 'admin' ? <Admin say={say} /> : <Customer say={say} />}
  </main>;
}
createRoot(document.getElementById('root')).render(<App />);
