"use client";
import { useEffect, useRef } from "react";
import { mountIslands } from "./world";
import "./islands.css";

export default function IslandDemo() {
  const root = useRef(null);
  useEffect(() => mountIslands(root.current), []);
  return <div ref={root} className="archipelago" lang="ru" />;
}
