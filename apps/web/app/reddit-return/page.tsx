"use client";
import {useEffect} from "react";
export default function ReturnPage(){
  useEffect(()=>{
    const params=new URLSearchParams(location.search);
    history.replaceState(null,"",location.pathname);
    if(window.opener){
      window.opener.postMessage({code:params.get("code"),state:params.get("state")},location.origin);
      window.close();
    }
  },[]);
  return <p>Return to your console. If the account is missing, restart authorization.</p>;
}
