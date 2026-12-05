import type { RuntimeExecution, RuntimeKind, RuntimeProbe } from './scientificRuntimeProfiles'

export const scientificSections = ['State', 'Workbench', 'Matrix', 'Environment', 'Commands', 'Boolean', 'Tests', 'Catalog', 'Benchmarks', 'Packages', 'Artifacts', 'History', 'Integration'] as const
export type ScientificSection = typeof scientificSections[number]

export interface ScientificCatalogTest {
  id: string
  name: string
  recipeId: string
  action: string
  expected: string
  requires?: 'datasets' | 'matrix' | 'integration'
}

export interface ScientificRuntimePlugin {
  kind: Exclude<RuntimeKind, 'custom'>
  name: string
  checks: RuntimeProbe[]
  configuredBackends: RuntimeExecution[]
  sections: ScientificSection[]
  environmentName: string
  commandView: 'mesh' | 'sage' | 'none'
  testView: 'cgal' | 'vtk' | 'candidate' | 'sage'
  artifactView: 'mesh' | 'none'
  integrationView: 'cgal' | 'unconfigured'
  versionArguments?: string[]
  sdk: boolean
  labProbe?: boolean
  holdTest?: boolean
  comparisonPresets?: boolean
  catalogTests?: ScientificCatalogTest[]
}

const common: ScientificSection[] = ['State', 'Matrix', 'Environment', 'Tests', 'Benchmarks', 'Packages', 'History', 'Integration']

// These declarations describe shipped UI and managed entry points, not installed libraries
// or certified capabilities. Qualification still comes from run-scoped evidence.
export const scientificRuntimePlugins: ScientificRuntimePlugin[] = [
  { kind: 'gmsh', name: 'Gmsh', environmentName: 'devshell-scientific', commandView: 'mesh', testView: 'candidate', artifactView: 'none', integrationView: 'unconfigured', sdk: false, labProbe: true, configuredBackends: ['windows-native'], sections: [...common, 'Commands'], checks: [{ id: 'gmsh.import', name: 'Executable / Python module probe', category: 'package' }] },
  { kind: 'sage', name: 'SageMath', environmentName: '', commandView: 'sage', testView: 'sage', artifactView: 'none', integrationView: 'unconfigured', sdk: false, configuredBackends: ['wsl'], sections: [...common, 'Commands', 'Catalog'], catalogTests: [
    { id: 'sage-version', name: 'SageMath installation', recipeId: 'sage.version', action: 'sage-recipe', expected: 'Sage version is recorded.' },
    { id: 'sage-factor', name: 'Exact factorization', recipeId: 'sage.factor-smoke', action: 'sage-recipe', expected: 'x² − 1 factors as (x − 1) × (x + 1).' },
    { id: 'sage-exact-suite', name: 'Exact algebra and quadratic field', recipeId: 'sage.qualify-exact', action: 'sage-recipe', expected: 'Twelve fixed positive and rejection cases save per-operation L3 evidence.' },
    { id: 'sage-reproducibility', name: 'Two-run exact reproducibility', recipeId: 'sage.reproduce-exact', action: 'sage-recipe', expected: 'Two independent twelve-case suites match after cold verification; candidate L4 only.' },
  ], checks: [{ id: 'sage.session', name: 'Sage interpreter smoke test', category: 'geometry' }] },
  { kind: 'python', name: 'Python / SciPy', environmentName: 'devshell-scientific', commandView: 'none', testView: 'candidate', artifactView: 'none', integrationView: 'unconfigured', versionArguments: ['--version'], sdk: false, configuredBackends: ['windows-native'], sections: common, checks: [{ id: 'python.scipy', name: 'Python / NumPy / SciPy imports and versions', category: 'package' }] },
]

export function scientificPlugin(kind: RuntimeKind): ScientificRuntimePlugin | undefined {
  return scientificRuntimePlugins.find(item => item.kind === kind)
}

export function runtimeSections(kind: RuntimeKind, execution: RuntimeExecution): ScientificSection[] {
  const plugin = scientificPlugin(kind)
  if (!plugin || !plugin.configuredBackends.includes(execution)) return ['State', 'Matrix', 'Environment', 'Packages', 'History']
  return scientificSections.filter(section => plugin.sections.includes(section))
}
