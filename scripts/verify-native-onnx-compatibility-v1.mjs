import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFile} from 'node:fs/promises';
import {dirname,join} from 'node:path';

// Resolve the actual native dependency used by Transformers, not the browser WASM runtime.
const require=createRequire(import.meta.url);
const fromTransformers=createRequire(require.resolve('@huggingface/transformers'));
const ort=fromTransformers('onnxruntime-node');
// Tiny ONNX Identity graph: float32[1] -> float32[1], opset 13, IR 8.
// Encode protobuf locally so this smoke test requires no model download.
const varint=n=>{const bytes=[];while(n>127){bytes.push((n&127)|128);n>>>=7}return Buffer.from([...bytes,n])};
const field=(n,value)=>Buffer.concat([varint(n*8+2),varint(value.length),value]);
const int=(n,value)=>Buffer.concat([varint(n*8),varint(value)]);
const str=(n,value)=>field(n,Buffer.from(value));
const msg=(...fields)=>Buffer.concat(fields);
const shape=field(1,int(1,1));
const type=field(1,msg(int(1,1),field(2,shape)));
const info=name=>msg(str(1,name),field(2,type));
const node=msg(str(1,'x'),str(2,'y'),str(4,'Identity'));
const graph=msg(field(1,node),str(2,'native-smoke'),field(11,info('x')),field(12,info('y')));
const model=msg(int(1,8),field(7,graph),field(8,int(2,13)));
const session=await ort.InferenceSession.create(model,{executionProviders:['cpu']});
try {
  const result=await session.run({x:new ort.Tensor('float32',Float32Array.of(42),[1])});
  assert.equal(result.y.data[0],42);
  assert.deepEqual(result.y.dims,[1]);
  console.log(JSON.stringify({ok:true,platform:process.platform,arch:process.arch,provider:'cpu',nativeInference:true}));
} finally {await session.release()}
