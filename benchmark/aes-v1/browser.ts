import { chromium } from "@playwright/test";
import { writeFileSync } from "node:fs";
import { performance } from "node:perf_hooks";
import { ROOT, SOURCE, bytes } from "./dataset";

async function main() {
  const base=process.argv[2]??"http://127.0.0.1:3000";
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH??"/usr/bin/chromium"});
  const output=[];
  try {
    for(const example of ["beyond-shortest","human-execution","roux-lse","zz-eocross"]){
      const context=await browser.newContext({viewport:{width:1440,height:900}});
      const page=await context.newPage();
      const times:Record<string,number>={};
      const step=async(key:string,operation:()=>Promise<unknown>)=>{
        const before=performance.now();await operation();times[key]=performance.now()-before;
      };
      try{
        await step("homepage",async()=>{await page.goto(base);await page.locator("#workbench-main h1").waitFor();});
        await page.getByRole("navigation",{name:"Primary"}).getByRole("link",{name:"Solver",exact:true}).click();
        await page.getByRole("combobox",{name:"Verified examples"}).waitFor();
        await step("example",async()=>{await page.getByRole("combobox",{name:"Verified examples"}).selectOption(example+"-v1");await page.getByRole("button",{name:"例を読み込む"}).click();await page.getByTestId("loaded-example").waitFor();});
        const search=page.getByRole("button",{name:/^Search ·/});
        await step("search",async()=>{await search.click();await page.getByTestId("substep-results").waitFor();await search.waitFor();await page.waitForFunction(()=>Array.from(document.querySelectorAll("button")).some(node=>node.textContent?.startsWith("Search ·")&&!node.disabled));});
        const row=page.getByTestId("substep-results").locator("tbody tr").first();
        const algorithm=await row.locator("th code").textContent();
        await step("selection",async()=>{await row.getByRole("button",{name:"再生・分析"}).click();await page.locator("#selected-candidate").waitFor();});
        await step("playback",async()=>{await page.getByTestId("next-step-button").click();await page.waitForFunction(()=>document.querySelector('[data-testid="current-step"]')?.textContent?.startsWith("1 /"));});
        const selected=page.locator("#selected-candidate");
        await step("save",async()=>{await selected.getByRole("button",{name:"Save algorithm"}).click();await selected.getByRole("link",{name:"Open in Library"}).waitFor();});
        await step("library",async()=>{await selected.getByRole("link",{name:"Open in Library"}).click();await page.locator('[aria-labelledby="algorithm-title"]').waitFor();});
        output.push({example,algorithm,times,error:null});
      }catch(error){output.push({example,times,error:String(error)});}
      finally{await context.close();}
    }
    writeFileSync(ROOT+"/results/browser.json",bytes({source:SOURCE,chromium:browser.version(),viewport:[1440,900],node:process.version,output}));
  }finally{await browser.close();}
}
void main();
