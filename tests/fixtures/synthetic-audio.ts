// Deterministic synthetic tone, not a human voice or personal data.
export function toneWav(seconds:number,frequency=440){
  const samples=Math.round(seconds*16000),pcm=Buffer.alloc(samples*2);
  for(let i=0;i<samples;i++)pcm.writeInt16LE(Math.round(Math.sin(2*Math.PI*frequency*i/16000)*3000),i*2);
  const header=Buffer.alloc(44);header.write("RIFF");header.writeUInt32LE(36+pcm.length,4);header.write("WAVEfmt ",8);
  header.writeUInt32LE(16,16);header.writeUInt16LE(1,20);header.writeUInt16LE(1,22);header.writeUInt32LE(16000,24);header.writeUInt32LE(32000,28);header.writeUInt16LE(2,32);header.writeUInt16LE(16,34);
  header.write("data",36);header.writeUInt32LE(pcm.length,40);
  return Buffer.concat([header,pcm]);
}
