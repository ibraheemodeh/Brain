'use strict';
const {createHash} = require('node:crypto');
const fs = require('node:fs');
const {studio} = require('./studio.cjs');

// Only the CLI operator supplies a path. Neither task JSON nor model replies
// can select files. Decode the exact bytes locally, without running page scripts.
async function inspectPng(file, expected) {
  const stat = fs.lstatSync(file);
  if (!stat.isFile() || stat.size > 12*1024*1024 || stat.size < 45) throw Error('Image size');
  const buf = fs.readFileSync(file);
  if (createHash('sha256').update(buf).digest('hex') !== expected ||
      buf.subarray(0,16).toString('hex') !== '89504e470d0a1a0a0000000d49484452')
    throw Error('Wrong design image');
  const width = buf.readUInt32BE(16), height = buf.readUInt32BE(20);
  if (Math.min(width,height)<240 || width*height > 16000000) throw Error('Image dimensions');
  const image = require('pngjs').PNG.sync.read(buf,{checkCRC:true});
  if (image.width!==width || image.height!==height) throw Error('Dimension mismatch');
  let first;
  for (let i=0; i<image.data.length; i+=4) {
    if (image.data[i+3]<=32) continue;
    const rgb=image.data.readUIntBE(i,3);
    if (first===undefined) first=rgb;
    else if (rgb!==first) return {digest:expected,width,height,decoded:true,contentApproved:false};
  }
  throw Error('Blank image');
}
async function present(packet,file) {
  packet=structuredClone(packet);
  const result=studio(packet);
  if(result.blockers.length) return result;
  if(!file) {
    result.status='NEEDS_EVIDENCE';
    result.blockers.push({owner:'designer',issue:'PNG_REQUIRED'});
    result.reports.designer.issues.push('PNG_REQUIRED');
    result.reports.brian.rework.push('designer');
    return result;
  }
  result.image=await inspectPng(file,packet.proposal.visual);
  result.status='WAITING_FOR_OWNER';
  return result;
}
module.exports={present,inspectPng};
