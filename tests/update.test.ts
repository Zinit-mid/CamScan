import test from 'node:test';
import assert from 'node:assert/strict';
import {chooseUpdate,compareVersion} from '../src/updateModel.ts';
const digest='sha256:'+'a'.repeat(64);
const release=(version:string)=>({tag_name:'v'+version,draft:false,assets:[{name:'ScanViet-'+version+'-arm64.apk',browser_download_url:'https://github.com/Zinit-mid/CamScan/releases/download/v'+version+'/ScanViet-'+version+'-arm64.apk',digest,size:39_000_000}]});
test('semantic version ordering, not string ordering',()=>{assert.equal(compareVersion('0.10.0','0.2.0'),1);assert.equal(compareVersion('1.0.0','1.0.0'),0)});
test('choose highest newer version, never downgrade',()=>{assert.equal(chooseUpdate([release('0.2.0'),release('0.10.0'),release('0.1.0')],'0.2.0')?.version,'0.10.0');assert.equal(chooseUpdate([release('0.1.0')],'0.2.0'),null)});
test('exclude alternate host, missing digest, and drafts',()=>{const bad=release('0.9.0');bad.assets[0].browser_download_url='https://evil.test/a.apk';const noHash=release('0.8.0');noHash.assets[0].digest='';assert.equal(chooseUpdate([bad,noHash,{...release('1.0.0'),draft:true}],'0.2.0'),null)});
