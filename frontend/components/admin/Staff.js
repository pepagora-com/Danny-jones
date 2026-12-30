'use client';
import { useState } from 'react';
import Dialog from '../Dialog';
import Field from '../Field';
import { Chip, Head, useAdmin, useLoad, Wait } from './ui';
import { api } from '@/lib/client';
import { time } from '@/lib/format';
export default function Staff() {
  const { lists, run, me } = useAdmin();
  const { data, error, again } = useLoad('/staff');
  const [row, setRow] = useState(null);
  const x = (key, label, more = {}) => <Field label={label} value={row[key] ?? ''} onChange={(e) => setRow({ ...row, [key]: e.target.value })} {...more} />;
  const role = row && lists.roles?.[row.role];
  return (
    <>
      <Head title="Staff"><button type="button" className="btn" onClick={() => setRow({ role: 'order', active: true })}>Add a person</button></Head>
      {!data ? <Wait error={error} /> : (
        <div className="panel flush"><div className="table-wrap"><table className="t"><thead><tr><th>Name</th><th>Email</th><th>Role</th><th>Last sign in</th><th>Phone code</th><th>State</th><th><span className="vh">Change</span></th></tr></thead>
          <tbody>{data.rows.map((s) => <tr key={s._id}><td><b>{s.name}</b></td><td>{s.email}</td><td>{lists.roles[s.role]?.name}</td><td>{s.lastSeen ? time(s.lastSeen) : 'Never'}</td><td>{s.twoStep ? 'Set up' : 'Not yet'}</td><td>{s.active ? <Chip s="shown">Open</Chip> : <Chip>Closed</Chip>}</td><td className="r"><button type="button" className="link" onClick={() => setRow({ ...s, password: '' })}>Change</button></td></tr>)}</tbody></table></div></div>
      )}
      <Dialog title={row?._id ? 'Change a person' : 'Add a person'} open={!!row} onClose={() => setRow(null)}>
        {row ? (
          <form className="stack" onSubmit={async (e) => { e.preventDefault(); const body = { name: row.name, email: row.email, role: row.role, active: row.active, password: row.password || '' }; if (await run(() => api(`/admin/staff${row._id ? `/${row._id}` : ''}`, { method: row._id ? 'PUT' : 'POST', body }), 'Saved.')) { setRow(null); again(); } }}>
            {x('name', 'Name')}{x('email', 'Email', { type: 'email' })}
            {x('role', 'Role', { as: 'select', hint: role?.note, children: Object.entries(lists.roles).map(([k, r]) => <option key={k} value={k}>{r.name}</option>) })}
            {role ? <details><summary>What this role may do</summary><ul className="log">{lists.rights.filter((r) => role.can.includes(r[0])).map((r) => <li key={r[0]}>{r[1]}</li>)}</ul></details> : null}
            {x('password', row._id ? 'New password, if needed' : 'First password', { type: 'text', autoComplete: 'off', hint: '10 characters or more. The person must change it at the first sign in.' })}
            <label className="check"><input type="checkbox" checked={!!row.active} onChange={(e) => setRow({ ...row, active: e.target.checked })} />May sign in</label>
            {row.twoStep && row._id !== me.id ? <details><summary>The phone is lost</summary><p className="small-text">Do this only when you have spoken to the person. At the next sign in they connect a new phone.</p><button type="button" className="btn line" onClick={async () => { if (await run(() => api(`/admin/staff/${row._id}/two-step/reset`, { method: 'POST' }), 'The next sign in asks for a new phone.')) { setRow(null); again(); } }}>Set back the authenticator app</button></details> : null}
            <button className="btn">Save</button>
          </form>
        ) : null}
      </Dialog>
    </>
  );
}
