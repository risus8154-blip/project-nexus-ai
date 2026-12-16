export type DeliveryOrder = {orderNo:number;itemId:string;quantity:number;xpReward:number;completed:boolean};
export const DELIVERY_NPCS = [
 {name:"Mira the Baker",emoji:"👩‍🍳",line:"The village oven is warm. Could you bring me fresh field produce?"},
 {name:"Elder Rowan",emoji:"🧓",line:"The old village pantry needs restocking before sunset."},
 {name:"Pip the Orchard Keeper",emoji:"🧑‍🌾",line:"A few fresh harvests would make the orchard festival brighter."},
 {name:"Captain Brine",emoji:"🧔",line:"The pier crew is hungry after a long morning on the water."},
 {name:"Tilly the Trader",emoji:"🧕",line:"Travellers are passing through. Help me prepare their provisions."},
 {name:"Nora the Innkeeper",emoji:"👩‍🌾",line:"The inn is busy today. The kitchen could use another delivery."}
] as const;
export function getDeliveryNpc(orderNo:number){
 return DELIVERY_NPCS[(Math.max(1,Math.floor(orderNo))-1)%DELIVERY_NPCS.length];
}
export function NpcDeliveryBoard({orders,inventory,busy,onClaim}:{orders:DeliveryOrder[];inventory:Record<string,number>;busy:boolean;onClaim:(orderNo:number)=>void}){
 return <section className="side-card npc-delivery-board" id="delivery-board" role="region" aria-label="Daily NPC delivery requests" tabIndex={0}>
  <div className="side-heading"><div><span className="eyebrow">VILLAGE REQUESTS · UTC RESET</span><h3>Village Delivery Board</h3></div><span>📦</span></div>
  <p className="side-intro">Neighbours post daily requests. Their orders and XP rewards are generated and validated by the server.</p>
  {orders.length===0?<p className="empty-market">No village requests are available yet. Check back after the board syncs.</p>:orders.map(order=>{
   const npc=getDeliveryNpc(order.orderNo);
   const itemEmoji=({sunflower:"🌻",wheat:"🌾",potato:"🥔",carrot:"🥕",tomato:"🍅"} as Record<string,string>)[order.itemId]||"📦";
   const owned=inventory[order.itemId]||0;
   return <article className={order.completed?"npc-order npc-order--done":"npc-order"} key={order.orderNo}>
    <div className="npc-order-person"><span className="npc-avatar" aria-hidden="true">{npc.emoji}</span><div><b>{npc.name}</b><small>Village neighbour · Request #{order.orderNo}</small></div>{order.completed?<span className="plot-status">DONE</span>:null}</div>
    <p className="npc-order-line">“{npc.line}”</p>
    <div className="npc-order-goods"><span>{itemEmoji} {order.quantity} {order.itemId}</span><span>🎖️ {order.xpReward} XP</span><small>In basket: {owned}</small></div>
    {order.completed?<span className="npc-order-complete">Delivery recorded for today</span>:<button onClick={()=>onClaim(order.orderNo)} disabled={busy||owned<order.quantity}>{busy?"Sending delivery…":owned<order.quantity?"Harvest "+(order.quantity-owned)+" more":"Deliver to "+npc.name.split(" ")[0]}</button>}
   </article>;
  })}
 </section>;
}
