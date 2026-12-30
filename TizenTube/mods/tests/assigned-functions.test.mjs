// Reading YouTube's player class without a JavaScript parser (utils/assignedFunctions.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { extractAssignedFunctions } from '../utils/assignedFunctions.js';

const pairs = code => extractAssignedFunctions(code).map(({ left, rhs }) => [left, rhs]);

test('finds the methods of a minified constructor in source order', () => {
  assert.deepEqual(pairs('function(a){var b=this;this.j=function(){return[{type:"A"},c?d:e]};this.K=x=>x.y,this.l=a?b:c;b.z=1}'), [
    ['this.j', 'function(){return[{type:"A"},c?d:e]}'], ['this.K', 'x=>x.y'], ['this.l', 'a?b:c'], ['b.z', '1'],
  ]);
});

test('brackets and quotes inside strings, templates, regular expressions and comments do not count', () => {
  assert.deepEqual(pairs('a.b="}";a.c=`${x?`}`:"`"}`;a.d=/[/}]\\/"/g.test(s);a.e=1/2/3;/* a.no=1; */a.f=")" // a.no=2\n;a.g=2'), [
    ['a.b', '"}"'], ['a.c', '`${x?`}`:"`"}`'], ['a.d', '/[/}]\\/"/g.test(s)'], ['a.e', '1/2/3'], ['a.f', '")"'], ['a.g', '2'],
  ]);
});

test('syntax that is newer than the old parser is no obstacle', () => {
  assert.deepEqual(pairs('class A extends B{#p=1;static q=2;constructor(){super();this.m=()=>this.props?.data??{...this.#p};this.n=async()=>{for await(const x of y)z?.[x]?.()};this.o??=1_000n}}'), [
    ['this.m', '()=>this.props?.data??{...this.#p}'], ['this.n', 'async()=>{for await(const x of y)z?.[x]?.()}'], ['this.o', '1_000n'],
  ]);
});

test('declarations, comparisons, defaults and plain variables are not properties', () => {
  assert.deepEqual(pairs('const [a,b]=c;let d=e.f==g,h=i.j===k;(l=1)=>l;x=y;if(m.n>=o||p.q!=r)s();'), []);
});

test('a statement may end with its line, and a line may go on', () => {
  assert.deepEqual(pairs('this.a = function () {\n  return 1\n}\nthis.b = c\n  .d(e)\nfoo()'), [
    ['this.a', 'function () {\n  return 1\n}'], ['this.b', 'c\n  .d(e)'],
  ]);
});

test('source it cannot read is refused instead of guessed at', () => {
  assert.throws(() => extractAssignedFunctions('a.b=(c'));
  assert.throws(() => extractAssignedFunctions('a.b=c}'));
});
