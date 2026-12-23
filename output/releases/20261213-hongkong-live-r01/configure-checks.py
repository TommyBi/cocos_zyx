from pathlib import Path
import json
root=Path('output/releases')
old=root/'20261212-xian-live-r01'
here=root/'20261213-hongkong-live-r01'
cfg=json.loads((here/'freeze.json').read_bytes()); prior=json.loads((old/'freeze.json').read_bytes())
hk=json.loads(Path('server/src/footprints-content/hongkong.json').read_bytes())
xa=json.loads(Path('server/src/footprints-content/xian.json').read_bytes())
for name in ('activate.sh','production-readback.cjs','staging-live.cjs','staging-caption.cjs','record.py','public-check.cjs','verify-transition.cjs'):
 s=(old/name).read_text().replace(prior['revision'],'PREVIOUS_CANDIDATE').replace(prior['previous'],cfg['previous']).replace('PREVIOUS_CANDIDATE',cfg['revision']).replace(old.name,here.name)
 for k in ['caption','completionQuote']:s=s.replace(json.dumps(xa[k],ensure_ascii=False)[1:-1],json.dumps(hk[k],ensure_ascii=False)[1:-1])
 if name=='staging-live.cjs':s=s.replace("'beijing','wuhan','xian']);","'beijing','wuhan','xian','hongkong']);")
 s=s.replace("c.id !== 'xian'","c.id !== 'hongkong'").replace("===\u0027xian\u0027","==='hongkong'").replace("=== \u0027xian\u0027","=== 'hongkong'").replace("get('xian')","get('hongkong')").replace(",'xian');",",'hongkong');")
 s=s.replace('XIAN_QA_API','HK_QA_API').replace('staging_xian_qa_','staging_hongkong_qa_').replace('xian_cocos_qa_','hongkong_cocos_qa_').replace('/cities/xian','/cities/hongkong').replace('/v4/xian','/v4/hongkong').replace('西北','港澳台').replace('twin-lamps','star-ferry-crossing-ferry')
 s=s.replace('len(b[\'cities\'])==9','len(b[\'cities\'])==10').replace('published.size,9','published.size,10').replace('cdnVerified"]==50','cdnVerified"]==48').replace("b['cdnVerified']==50","b['cdnVerified']==48").replace('cityArtFilesVerified=50','cityArtFilesVerified=48').replace('Object.keys(manifest).length,50','Object.keys(manifest).length,48')
 s=s.replace('==180','==140').replace('paid,180','paid,140').replace('stars:26','stars:22').replace('footprintStars,26','footprintStars,22').replace('length,26','length,22').replace('total,26','total,22').replace('video.length,8','video.length,7').replace('videoElements.length,8','videoElements.length,7').replace('cost,130','cost,90').replace('Balance,124','Balance,126').replace('127.0.0.1:7683','127.0.0.1:7673')
 if name=='verify-transition.cjs':s=s.replace("const leaves='garlic'","const leaves='star-ferry-deck-lamp'").replace('legacy.prices[leaves],3','legacy.prices[leaves],2').replace('146','147')
 if name=='staging-caption.cjs':
  s=s.replace("      await page.reload();","""      await page.reload();""")
  target="      await wait(()=>window.panel()?.city?.id==='hongkong'&&!window.panel().loading&&window.panel().city.count===1);"
  assert target in s
  s=s.replace(target,target+"""
      await tap('footprintsCityAction');await wait(()=>window.nodeNamed('footprintsExploreHud')?.opacity===255);
      const city=require('./cities.json').cities.find(c=>c.id==='hongkong');
      for (const id of city.order.slice(1)) {
        await wait(()=>!window.panel().busy && window.panel().purchases.length===0 && window.panel().openings.size===0);
        await tap('footprintLock-'+id);
        if (city.pricing.videoElements.includes(id)) {
          await wait(()=>!!window.nodeNamed('button_模拟观看完成'));
          await page.waitForTimeout(550);await tap('button_模拟观看完成');
        }
        await page.waitForFunction(id=>window.panel().canvas?.data.unlocked.includes(id),id);
      }
      await page.waitForFunction(text=>window.nodeNamed('footprintsCompletionQuote')?.children
        .filter(n=>n.opacity>=250).map(n=>n.getComponent(cc.Label)?.string||'').join('')===text,city.completionQuote);
      await wait(()=>window.nodeNamed('footprintsExploreShare')?.opacity===255);
      await tap('footprintsExploreShare');
      const card=page.locator('dialog img[alt="香港分享图"]');await card.waitFor({state:'visible'});
      assert.equal(await card.evaluate(async img=>{await img.decode();return img.naturalWidth+'x'+img.naturalHeight}),'500x400');
      assert.equal(await page.locator('dialog p').textContent(),city.caption);
      await page.screenshot({path:path.join(__dirname,'staging-funded-share.png')});""")
  s=s.replace('reentry:funded','reentry:funded,completionAndShare:funded')
 if name=='activate.sh':s=s.replace('and a["publicClient"]["frozenLoads"]>0','and a["publicClient"]["frozenLoads"]>0 and a["fundedClient"]["completionAndShare"]')
 (here/('staging-client.cjs' if name=='staging-caption.cjs' else name)).write_text(s)
