/* Generate text-only PDF and Word files from the current CV DOM. */
(function () {
  'use strict';
  const button = document.getElementById('download-cv');
  const wordButton = document.getElementById('download-cv-word');
  if (!button || !wordButton) return;
  const status = document.getElementById('cv-status');
  const fallback = document.getElementById('print-cv');
  const en = document.documentElement.lang === 'en';
  let dependencies;
  let wordDependencies;
  let fontBytes;

  function loadScript(src, globalName) {
    if (window[globalName]) return Promise.resolve();
    return new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = src;
      script.onload = () => window[globalName] ? resolve() : reject(new Error('Missing ' + globalName));
      script.onerror = () => { script.remove(); reject(new Error('Could not load ' + src)); };
      document.head.appendChild(script);
    });
  }
  async function loadDependencies() {
    if (!dependencies) {
      dependencies = Promise.all([
        loadScript('js/vendor/pdf-lib.min.js', 'PDFLib'),
        loadScript('js/vendor/fontkit.umd.min.js', 'fontkit'),
        fetch('assets/fonts/NotoSansJP-Regular.ttf').then(response => {
          if (!response.ok) throw new Error('Could not load the PDF font');
          return response.arrayBuffer();
        }).then(bytes => { fontBytes = bytes; })
      ]).catch(error => { dependencies = null; throw error; });
    }
    await dependencies;
  }

  // Preserve list hierarchy, line breaks, and chemical formula subscripts.
  function readText(node) {
    if (node.nodeType === Node.TEXT_NODE) return node.textContent.replace(/\s+/g, ' ');
    if (node.nodeType !== Node.ELEMENT_NODE) return '';
    if (node.matches('ul, ol')) return '';
    if (node.tagName === 'BR') return '\n';
    if (node.tagName === 'SUB') return node.textContent.replace(/[0-9]/g, c => '₀₁₂₃₄₅₆₇₈₉'[Number(c)]);
    const text = Array.from(node.childNodes, readText).join('');
    return node.classList.contains('cv-date') ? text.trim() + '\n' : text;
  }
  function cleanText(node) {
    return readText(node).split('\n').map(line => line.replace(/\s+/g, ' ').trim()).filter(Boolean).join('\n');
  }
  function readBlocks(container, depth = 0) {
    const blocks = [];
    for (const el of container.children) {
      if (/^H[1-6]$/.test(el.tagName)) blocks.push({kind:'heading', text:cleanText(el), depth, level:Math.max(1,Number(el.tagName[1])-1)});
      else if (el.matches('ul, ol')) blocks.push(...readBlocks(el, depth));
      else if (el.tagName === 'LI') {
        blocks.push({kind:'item', text:cleanText(el), depth, date:el.querySelector(':scope > .cv-date')?.textContent.trim()});
        for (const list of el.children) if (list.matches('ul, ol')) blocks.push(...readBlocks(list, depth+1));
      } else if (el.matches('section, div')) blocks.push(...readBlocks(el, depth));
      else if (el.tagName === 'P') blocks.push({kind:'paragraph', text:cleanText(el), depth});
    }
    return blocks.filter(block => block.text);
  }
  async function buildPDF() {
    const {PDFDocument, rgb} = window.PDFLib;
    const pdf = await PDFDocument.create();
    pdf.registerFontkit(window.fontkit);
    // Embed the complete font: fontkit's TTF subsets can lose glyphs in
    // macOS Preview/CoreText even when the PDF's text extraction is correct.
    const font = await pdf.embedFont(fontBytes);
    const name = document.querySelector('[data-cv-name]').textContent.trim();
    const role = document.querySelector('[data-cv-role]').textContent.trim();
    pdf.setTitle(name + ' — Curriculum Vitae');
    pdf.setAuthor(name);
    pdf.setSubject(en ? 'Curriculum Vitae' : '経歴');
    pdf.setLanguage(en ? 'en' : 'ja');
    const ink = rgb(.12,.15,.14), muted = rgb(.37,.42,.39), rule = rgb(.82,.85,.83);
    const W = 595.28, H = 841.89, margin = 48, bottom = 54;
    let page, y;
    // Noto Sans JP does not include Unicode subscript digits. Draw them using
    // the regular digits at a smaller size and a lowered baseline instead.
    function runs(text, size) {
      return text.split(/([₀-₉]+)/u).filter(Boolean).map(part => {
        const sub = /^[₀-₉]+$/u.test(part);
        return {
          text: sub ? part.replace(/[₀-₉]/gu, c => String('₀₁₂₃₄₅₆₇₈₉'.indexOf(c))) : part,
          size: sub ? size * .68 : size,
          offset: sub ? size * .2 : 0
        };
      });
    }
    function textWidth(text, size) {
      return runs(text,size).reduce((width,run) => width + font.widthOfTextAtSize(run.text,run.size),0);
    }
    function addPage(first = false) {
      page = pdf.addPage([W,H]); y = H-margin;
      if (!first) {
        page.drawText(name + ' / Curriculum Vitae', {x:margin,y,size:9,font,color:muted});
        y -= 26;
      }
    }
    function wrap(text, size, maxWidth) {
      const lines = [];
      for (const paragraph of text.split('\n')) {
        let line = '';
        // Keep Latin words intact; allow Japanese wrapping between characters.
        const tokens = paragraph.match(/[\x21-\x7e]+|\s+|[^\x00-\x7f]/gu) || [];
        for (let token of tokens) {
          if (!line) token = token.trimStart();
          if (!token) continue;
          if (textWidth(line+token,size) <= maxWidth) { line += token; continue; }
          if (line.trim()) { lines.push(line.trimEnd()); line=''; }
          for (const char of token.trimStart()) {
            if (line && textWidth(line+char,size) > maxWidth) { lines.push(line); line=''; }
            line += char;
          }
        }
        if (line.trim()) lines.push(line.trimEnd());
      }
      return lines;
    }
    function write(lines, {size = 10, x = margin, leading = 16, color = ink} = {}) {
      for (const line of lines) {
        if (y < bottom+leading) addPage();
        let cursor = x;
        for (const run of runs(line,size)) {
          page.drawText(run.text, {x:cursor,y:y-run.offset,size:run.size,font,color});
          cursor += font.widthOfTextAtSize(run.text,run.size);
        }
        y -= leading;
      }
    }
    addPage(true);
    write([name], {size:25, leading:36});
    write([role], {size:10, leading:22, color:muted});
    write(['Curriculum Vitae'], {size:10, leading:24, color:muted});
    page.drawLine({start:{x:margin,y:y+8},end:{x:W-margin,y:y+8},thickness:.7,color:rule});
    y -= 8;
    const blocks = readBlocks(document.getElementById('cv-content'));
    blocks.forEach((block, index) => {
      if (block.kind === 'heading') {
        const lines = wrap(block.text, 11.5, W-margin*2);
        const next = blocks[index+1];
        const nextLines = next ? wrap(next.text,10,W-margin*2-next.depth*14).length : 0;
        const required = 20+lines.length*17+Math.min(nextLines,5)*16;
        if (y-required < bottom) addPage();
        y -= 16;
        write(lines, {size:11.5, leading:17}); y -= 7;
      } else {
        const x = margin+block.depth*14;
        const size = block.depth ? 9.5 : 10;
        const lines = wrap(block.text,size,W-margin-x);
        // Keep ordinary entries together, but split arbitrarily long additions safely.
        const needed = lines.length*16+8;
        if (needed < H-margin-bottom-30 && y-needed < bottom) addPage();
        write(lines, {size,x,color:block.depth ? muted : ink}); y -= block.depth ? 4 : 9;
      }
    });
    const pages = pdf.getPages();
    pages.forEach((p,i) => {
      p.drawLine({start:{x:margin,y:39},end:{x:W-margin,y:39},thickness:.5,color:rule});
      p.drawText(name, {x:margin,y:25,size:8,font,color:muted});
      const number = (i+1)+' / '+pages.length;
      p.drawText(number, {x:W-margin-font.widthOfTextAtSize(number,8),y:25,size:8,font,color:muted});
    });
    return pdf.save();
  }
  async function buildWord() {
    if (!wordDependencies) wordDependencies = loadScript('js/vendor/docx.iife.js','docx')
      .catch(error => {wordDependencies=null;throw error;});
    await wordDependencies;
    const {Document, Paragraph, TextRun, Packer, Footer, PageNumber, AlignmentType, LevelFormat} = window.docx;
    const name = document.querySelector('[data-cv-name]').textContent.trim();
    const role = document.querySelector('[data-cv-role]').textContent.trim();
    // compact_reference_guide, with named CV overrides: A4 / 48pt margins,
    // monochrome hierarchy matching the PDF, and Japanese font fallback.
    // Header pattern: a compact, left-aligned memo_masthead title stack.
    const font = {ascii:'Calibri',hAnsi:'Calibri',eastAsia:'Yu Gothic',cs:'Calibri'};
    const ink='202624', muted='626C67';
    const run = {font,size:22,color:ink,language:{value:en?'en-US':'ja-JP',eastAsia:'ja-JP'}};
    const spacing = {before:0,after:120,line:300};
    function style(id,size,before,after,extra={}) {
      return {id,name:id,basedOn:'Normal',next:'Normal',run:{...run,size,color:ink,...extra},paragraph:{spacing:{before,after,line:300},widowControl:true}};
    }
    // Convert chemical subscripts into native Word formatting, so they remain
    // editable and do not depend on the font containing Unicode subscript glyphs.
    function textRuns(text, options={}) {
      return text.split(/([₀-₉]+)/u).filter(Boolean).map(part => {
        const sub=/^[₀-₉]+$/u.test(part);
        return new TextRun({...options,text:sub?part.replace(/[₀-₉]/gu,c=>String('₀₁₂₃₄₅₆₇₈₉'.indexOf(c))):part,subScript:sub});
      });
    }
    const children = [
      new Paragraph({style:'Title',children:textRuns(name)}),
      new Paragraph({style:'Subtitle',children:textRuns(role)}),
      new Paragraph({style:'Subtitle',children:textRuns('Curriculum Vitae')})
    ];
    for (const block of readBlocks(document.getElementById('cv-content'))) {
      if (block.kind==='heading') {
        children.push(new Paragraph({style:'Heading'+Math.min(block.level,3),children:textRuns(block.text)}));
        continue;
      }
      const lines=block.text.split('\n'), contents=[];
      lines.forEach((line,i)=>{
        if(i) contents.push(new TextRun({break:1}));
        contents.push(...textRuns(line, i===0 && block.date ? {color:muted,size:19} : {}));
      });
      children.push(new Paragraph({
        style:block.kind==='item'?'CVEntry':'Normal',
        ...(block.kind==='item'?{numbering:{reference:'cv-entries',level:Math.min(block.depth,8)}}:{}),
        children:contents
      }));
    }
    const headings=[1,2,3].map((level)=>({
      ...style('Heading'+level,[26,24,22][level-1],[360,280,200][level-1],[200,140,100][level-1],{bold:true}),
      paragraph:{spacing:{before:[360,280,200][level-1],after:[200,140,100][level-1],line:300},keepNext:true,keepLines:true,outlineLevel:level-1}
    }));
    const doc = new Document({
      creator:name,title:name+' — Curriculum Vitae',subject:en?'Curriculum Vitae':'経歴',
      styles:{default:{document:{run,paragraph:{spacing,widowControl:true}},
        title:style('Title',50,0,120,{bold:true}),
        heading1:headings[0],heading2:headings[1],heading3:headings[2]
      },paragraphStyles:[
        {id:'Normal',name:'Normal',run,paragraph:{spacing,widowControl:true}},
        style('Subtitle',20,0,120,{color:muted}),
        {...style('CVEntry',22,0,80),paragraph:{spacing:{before:0,after:80,line:300},widowControl:true}},
        style('CVFooter',16,0,0,{color:muted})
      ]},
      numbering:{config:[{reference:'cv-entries',levels:Array.from({length:9},(_,level)=>({
        level,format:LevelFormat.BULLET,text:level%2?'–':'•',alignment:AlignmentType.LEFT,
        style:{run:{font},paragraph:{indent:{left:540+level*360,hanging:270},spacing:{before:0,after:80,line:300}}}
      }))}]},
      sections:[{
        properties:{page:{size:{width:11906,height:16838},margin:{top:960,right:960,bottom:960,left:960,header:480,footer:480}}},
        footers:{default:new Footer({children:[new Paragraph({style:'CVFooter',alignment:AlignmentType.RIGHT,children:[
          ...textRuns(name+'   ·   '),new TextRun({children:[PageNumber.CURRENT,' / ',PageNumber.TOTAL_PAGES]})
        ]})]})},
        children
      }]
    });
    return Packer.toBlob(doc);
  }

  button.hidden = false; wordButton.hidden = false;
  fallback.addEventListener('click', () => window.print());
  async function download(format, selectedButton) {
    const label=selectedButton.querySelector('span'), originalLabel=label.textContent;
    const title=format==='pdf'?'PDF':'Word';
    button.disabled = true; wordButton.disabled = true;
    selectedButton.setAttribute('aria-busy','true');
    fallback.hidden = true;
    label.textContent = en ? 'Preparing '+title+'…' : title+'を作成中…';
    status.textContent = en ? 'Preparing your CV.' : 'CVを作成しています。';
    try {
      let blob;
      if(format==='pdf') {
        await loadDependencies();
        blob=new Blob([await buildPDF()],{type:'application/pdf'});
      } else blob=await buildWord();
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url; link.download = 'Matsumoto_CV_' + (en ? 'EN' : 'JA') + '.'+format;
      document.body.appendChild(link); link.click(); link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 60000);
      status.textContent = en ? 'Your '+title+' file is ready.' : title+'を作成しました。';
    } catch (error) {
      console.error('CV '+title+' generation failed:', error);
      status.textContent = en ? 'Could not create the '+title+' file. Please retry.' : title+'を作成できませんでした。もう一度お試しください。';
      fallback.hidden = format!=='pdf';
    } finally {
      button.disabled = false; wordButton.disabled = false;
      selectedButton.removeAttribute('aria-busy'); label.textContent = originalLabel;
    }
  }
  button.addEventListener('click',()=>download('pdf',button));
  wordButton.addEventListener('click',()=>download('docx',wordButton));
})();
