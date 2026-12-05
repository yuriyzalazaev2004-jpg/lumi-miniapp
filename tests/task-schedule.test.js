import { test } from 'node:test';
import assert from 'node:assert/strict';
import { actions } from '../app/records.js';
import { keys } from '../app/model.js';
import { merge } from '../cloud-sync.js';

test('task and event scheduling share optional end time and persist icon settings', () => {
  for (const kind of ['task', 'event']) {
    let editor, items = [{ id:'old', title:'Existing', kind, time:'09:00', notes:'Keep' }];
    const state = { update(key, update) { assert.equal(key, keys.items); items = update(items); } };
    const records = actions(state, value => { editor = value; }, assert.fail);
    records.item(kind, items[0]);
    assert.deepEqual(editor.fields.filter(field => ['time','endTime','taskIcon','iconColor'].includes(field.name)).map(field => field.name),
      ['time','endTime','taskIcon','iconColor']);
    assert.throws(() => editor.save({ time:'', endTime:'10:00' }), /позже/);
    assert.throws(() => editor.save({ time:'12:00', endTime:'11:00' }), /позже/);
    assert.equal(items[0].notes,'Keep');
    editor.save({ time:'12:00', endTime:'13:30', taskIcon:'art', iconColor:'#478bd5' });
    assert.deepEqual(items[0], { id:'old', title:'Existing', kind, time:'12:00', notes:'Keep',
      endTime:'13:30', taskIcon:'art', iconColor:'#478bd5' });
    records.item(kind, items[0]);
    assert.equal(editor.initial.endTime,'13:30');
    editor.save({ time:'12:00', endTime:'' });
    assert.equal(items[0].endTime,'');
  }
});

test('schedule fields and independent edits survive cloud merge', () => {
  const base = [{ id:'old', time:'09:00', title:'Design' }];
  const local = [{ ...base[0], endTime:'11:30', taskIcon:'art', iconColor:'#478bd5' }];
  const remote = [{ ...base[0], title:'New name' }];
  const [record] = merge(base, local, remote);
  assert.deepEqual({ ...record }, { ...local[0], title:'New name' });
});
