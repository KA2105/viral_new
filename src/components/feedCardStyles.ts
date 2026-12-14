import { StyleSheet } from 'react-native';
export const feedCardStyles = StyleSheet.create({
 card:{backgroundColor:'#101218',borderRadius:0,padding:16,marginBottom:0,borderBottomWidth:1,borderBottomColor:'#242630'},
 header:{flexDirection:'row',alignItems:'center',gap:10,marginBottom:8},avatar:{width:36,height:36,borderRadius:18,backgroundColor:'#24263B',alignItems:'center',justifyContent:'center'},
 author:{fontSize:13,color:'#E5E7F3',fontWeight:'500'},meta:{fontSize:11,color:'#9CA3C2',marginVertical:3},
 title:{fontSize:15,fontWeight:'700',color:'#FFF',marginBottom:4},body:{fontSize:13,color:'#D7DBF0',lineHeight:20,marginTop:4,marginBottom:8},
 action:{minHeight:40,justifyContent:'center',alignItems:'center',borderWidth:1,borderColor:'#353848',borderRadius:8,marginTop:8,paddingHorizontal:12},actionText:{color:'#F4F4F8',fontSize:13,fontWeight:'600'},
});
