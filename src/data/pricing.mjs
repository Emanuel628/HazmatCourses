import {catalog} from '../components/catalog.mjs';

const onboardingOffers={
 ground:{price:249,description:'Learn U.S. DOT hazardous materials shipping requirements, including classification, packaging, markings, labels, placards, shipping papers and safety responsibilities.'},
 air:{price:229,description:'Learn dangerous goods shipping by air, including classification, packing instructions, quantity limits, labeling and transport documentation.'},
 sea:{price:249,description:'Study packaged dangerous goods shipping by vessel, including marine pollutants, packaging, declarations, stowage and segregation.'},
 'cdl-prep':{price:19,description:'Prepare for the CDL hazmat knowledge exam with focused lessons on placards, shipping papers, driver responsibilities and emergency procedures. Study aid only. Does not satisfy ELDT requirements.'},
 forklift:{price:29,description:'Learn forklift inspections, load stability, capacity and safe operation around pedestrians. Practical training and workplace evaluation are also required.'}
};
export const onboardingCourses=catalog.filter(c=>c.id!=='cdl-practice').map(c=>({...c,...onboardingOffers[c.id]}));
export const hazmatBundle={ids:['ground','air','sea'],price:599};
export const hazmatBundleRegular=hazmatBundle.ids.reduce((sum,id)=>sum+onboardingOffers[id].price,0);
