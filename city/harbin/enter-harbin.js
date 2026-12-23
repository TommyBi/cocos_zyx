// For direct links only. Enter through the same two Cocos controls as a manual visit.
(() => {
    if (new URLSearchParams(location.search).get('enter') !== 'harbin') return;
    const end = Date.now()+45000;
    function find(name, root=window.cc?.director?.getScene()) {
        if(!root || (!(root instanceof cc.Scene) && !root.activeInHierarchy))return;
        if(root.name===name)return root;
        for(const child of root.children){const hit=find(name,child);if(hit)return hit;}
    }
    function press(node) {
        node.emit(cc.Node.EventType.TOUCH_END,{getLocation:()=>cc.v2(),stopPropagation(){}});
    }
    let entered=false;
    const timer=setInterval(()=>{
        if(Date.now()>end){clearInterval(timer);return;}
        const entry=find('footprintsEntry');
        if(!entered && entry && entry.getComponent(cc.Button)?.interactable!==false){
            entered=true;
            press(entry);
            if(new URLSearchParams(location.search).get('view')==='station')clearInterval(timer);
            return;
        }
        const panel=find('footprintsOverlay')?._components.find(c=>Array.isArray(c.cities));
        const travel=find('footprintsCityAction');
        if(panel?.city?.id==='harbin' && panel.city.owned && panel.canvas?.full && !panel.loading && !panel.busy &&
            travel && travel.getComponent(cc.Button)?.interactable!==false){
            clearInterval(timer);
            press(travel);
        }
    },100);
})();
