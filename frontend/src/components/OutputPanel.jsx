const OutputPanel = ({ output }) => {
  return (
    <div className="h-full bg-base-100 flex flex-col">
      <div className="px-4 py-2 bg-base-200 border-b border-base-300 font-semibold text-sm">
        Output
      </div>
      <div className="flex-1 overflow-auto p-4">
        {output === null ? (
          <p className="text-base-content/50 text-sm">Click "Run Code" to see the output here...</p>
        ) : output.status ? (
          // Display structured submission data
          <div className="space-y-4">
            <div className="flex items-center gap-2">
              <span className={`badge ${output.status === 'passed' ? 'badge-success' : 'badge-error'}`}>
                {output.status === 'passed' ? 'Accepted / Passed All Tests' : 'Compilation Error / Wrong Answer'}
              </span>
              <span className="text-xs font-semibold text-base-content/70">
                {output.status === 'passed' ? 'Passed' : 'Failed'} {output.passedTests} / {output.totalTests} Test Cases
              </span>
            </div>

            <div className="bg-base-200 p-3 rounded-lg">
              <div className="text-xs font-semibold text-base-content/50 mb-1">STDOUT / COMPILATION OUTPUT</div>
              <pre className={`text-sm font-mono whitespace-pre-wrap ${output.status === 'passed' ? 'text-success' : 'text-error'}`}>
                {output.output || "No output"}
              </pre>
            </div>

            <div className="flex gap-4 text-xs font-semibold text-base-content/50">
              <div>Runtime: <span className="text-base-content/90">{output.runtime}</span></div>
              <div>Memory: <span className="text-base-content/90">{output.memory}</span></div>
            </div>
          </div>
        ) : output.success !== undefined ? (
          // Fallback for previous simple format just in case
          output.success ? (
            <pre className="text-sm font-mono text-success whitespace-pre-wrap">{output.output}</pre>
          ) : (
            <div>
              {output.output && (
                <pre className="text-sm font-mono text-base-content whitespace-pre-wrap mb-2">
                  {output.output}
                </pre>
              )}
              <pre className="text-sm font-mono text-error whitespace-pre-wrap">{output.error}</pre>
            </div>
          )
        ) : null}
      </div>
    </div>
  );
}
export default OutputPanel;